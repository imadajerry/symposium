package com.quickquery.portal.service;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;
import com.quickquery.portal.config.QuickQueryProperties;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.client.RestClient;

@Service
public class OllamaService {
  private static final Logger log = LoggerFactory.getLogger(OllamaService.class);
  private static final ObjectMapper MAPPER = new ObjectMapper();

  /** Default Gemini model alias; always points at Google's current Flash model. */
  static final String BUSY_MESSAGE = "Gemini is busy right now. Please try again in a few minutes.";

  static final String DEFAULT_GEMINI_MODEL = "gemini-flash-latest";

  /** Max syllabus chars per Gemini request (~15k tokens in, leaves ample room for JSON out). */
  private static final int GEMINI_SYLLABUS_CHUNK_CHARS = 60_000;

  /** Max syllabus chars per Ollama request, sized to fit {@link #OLLAMA_NUM_CTX} with the output. */
  private static final int OLLAMA_SYLLABUS_CHUNK_CHARS = 8_000;

  private static final int GEMINI_MAX_OUTPUT_TOKENS = 32_768;
  private static final int OLLAMA_NUM_CTX = 16_384;
  private static final int OLLAMA_NUM_PREDICT = 8_192;

  /** Number of previous conversation turns included for follow-up questions. */
  private static final int HISTORY_TURNS = 6;

  private final RestClient restClient;
  private final RestClient geminiRestClient;
  private final QuickQueryProperties properties;
  /** Pause before retry n (ms); package-private so tests can shorten it. */
  long[] retryDelaysMs = {1_000, 3_000};

  @Autowired
  public OllamaService(QuickQueryProperties properties) {
    this(properties, 240_000);
  }

  /** Package-private so tests can use a short read timeout. */
  OllamaService(QuickQueryProperties properties, int readTimeoutMs) {
    this.properties = properties;
    // 120 s read timeout — local LLM generation can be slow but shouldn't hang forever
    var factory = new SimpleClientHttpRequestFactory();
    factory.setConnectTimeout(10_000);
    factory.setReadTimeout(readTimeoutMs);  // default 4 min; applies per read, so streaming keeps it alive — 4096-token output needs more time
    this.restClient = RestClient.builder()
        .baseUrl(properties.ollamaUrl())
        .requestFactory(factory)
        .build();
    this.geminiRestClient = RestClient.builder()
        .baseUrl(properties.geminiBaseUrlOrDefault())
        .requestFactory(factory)
        .build();
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /**
   * Extracts a structured {@code {"modules":[…]}} outline from the syllabus text.
   *
   * <p>The whole syllabus is processed: long documents are split at Unit/Module/Chapter
   * headings into parts that fit the model's context window, each part is extracted
   * separately, and the resulting modules are merged. If any part fails, the result is
   * marked as failed (with the reason) instead of silently returning placeholder content.
   */
  public GeneratedJson generateSyllabusContent(String syllabusText) {
    String text = syllabusText == null ? "" : syllabusText.strip();
    String fallback = fallbackSyllabusJson(text);
    if (text.isBlank()) {
      return GeneratedJson.failed(null, fallback, "No text could be extracted from the syllabus file.");
    }

    int chunkChars = hasGemini() ? GEMINI_SYLLABUS_CHUNK_CHARS : OLLAMA_SYLLABUS_CHUNK_CHARS;
    List<String> parts = SyllabusSplitter.split(text, chunkChars);
    ArrayNode modules = MAPPER.createArrayNode();
    StringBuilder raw = new StringBuilder();
    ObjectNode courseInfo = MAPPER.createObjectNode();
    Set<String> prerequisites = new java.util.LinkedHashSet<>();

    for (int i = 0; i < parts.size(); i++) {
      LlmJson result = generateJson(syllabusPrompt(parts.get(i), i + 1, parts.size()));
      if (result.raw() != null) {
        if (!raw.isEmpty()) raw.append("\n\n");
        raw.append(result.raw());
      }
      if (result.json() == null) {
        String where = parts.size() > 1 ? " (part " + (i + 1) + " of " + parts.size() + ")" : "";
        return GeneratedJson.failed(raw.isEmpty() ? null : raw.toString(), fallback, result.error() + where);
      }
      for (String field : List.of("courseTitle", "overview")) {
        String value = result.json().path(field).asText("").trim();
        if (!value.isEmpty() && !courseInfo.has(field)) courseInfo.put(field, value);
      }
      result.json().path("prerequisites").forEach(p -> {
        String value = p.asText("").trim();
        if (!value.isEmpty()) prerequisites.add(value);
      });
      JsonNode partModules = result.json().path("modules");
      if (partModules.isArray()) partModules.forEach(modules::add);
    }

    ArrayNode merged = SyllabusSplitter.mergeContinuedModules(modules);
    if (merged.isEmpty()) {
      return GeneratedJson.failed(raw.toString(), fallback, "The AI response did not contain any modules.");
    }
    SyllabusSplitter.normaliseWeightage(merged);

    ObjectNode root = MAPPER.createObjectNode();
    root.put("courseTitle", courseInfo.path("courseTitle").asText(""));
    root.put("overview", courseInfo.path("overview").asText(""));
    ArrayNode prereqs = root.putArray("prerequisites");
    prerequisites.forEach(prereqs::add);
    root.set("modules", merged);
    log.info("Syllabus extracted: {} modules from {} chars in {} part(s)", merged.size(), text.length(), parts.size());
    return new GeneratedJson(raw.toString(), root.toString(), null);
  }

  private String syllabusPrompt(String syllabusPart, int partNumber, int totalParts) {
    String partNote = totalParts <= 1 ? "" : """

        NOTE: The syllabus is long, so you are seeing part %d of %d. Extract ONLY the units in this part.
        If this part starts in the middle of a unit (no unit heading before the first topics),
        put those topics in a module whose title is exactly "(continued)".
        """.formatted(partNumber, totalParts);

    return """
        You are a curriculum data extractor. Your ONLY job is to read the syllabus below and
        convert it into JSON. Do NOT summarize, do NOT paraphrase, do NOT invent content.
        Copy topic names and subtopics exactly as they appear in the syllabus.

        Output ONLY valid JSON — no explanation, no markdown, no code fences. Use this schema:
        {
          "courseTitle": "<course name as written, or empty string if not stated>",
          "overview": "<two or three sentences describing what the whole course covers>",
          "prerequisites": ["<prerequisite course or skill stated in the syllabus>"],
          "modules": [
            {
              "title": "<Unit/Module title exactly as written, e.g. Unit I: Introduction to Python>",
              "weightagePercent": <hours or marks weight as a number, 0 if not stated>,
              "topics": [
                "<subtopic exactly as written>",
                "<subtopic exactly as written>"
              ],
              "learningObjectives": ["<objective verbatim from syllabus>"],
              "summary": "<two sentences describing what this unit covers and why it matters>",
              "keyTerms": ["<important technical term from this unit>"],
              "difficulty": "<Introductory | Intermediate | Advanced>",
              "estimatedHours": <lecture hours if stated, otherwise 0>,
              "suggestedResources": ["<textbook or reference listed in syllabus>"]
            }
          ]
        }

        CRITICAL RULES:
        - One module object per Unit/Module/Chapter found in the syllabus.
        - The topics array MUST list every subtopic and sub-subtopic from that unit. Do not merge or skip any.
        - Copy topic names verbatim — do not rephrase.
        - If the syllabus has 5 units, the modules array must have exactly 5 objects.
        - suggestedResources should list actual book/reference names from the syllabus if present.
        - summary, overview, keyTerms and difficulty are the only fields you may write in your own words;
          keyTerms should be 3 to 8 terms taken from the unit's topics.
        - weightagePercent should reflect stated hours or marks; use 0 when nothing is stated.
        - Do NOT output anything outside the JSON object.
        """ + partNote + "\nSyllabus text:\n" + syllabusPart;
  }

  /** A previous turn of the conversation, oldest first. */
  public record Turn(String role, String content) {}

  /**
   * Answers a student question with retrieval-augmented generation: the most relevant chunks
   * of approved course content are given to the model as numbered sources, and the model is
   * asked to cite them. Recent conversation turns are included so follow-up questions work.
   */
  public String answerStudentQuestion(String question, String subjectTitle,
      List<RetrievalService.Retrieved> sources, List<Turn> history) {
    return streamStudentAnswer(question, subjectTitle, sources, history, null);
  }

  private static final java.util.regex.Pattern FOLLOW_UP = java.util.regex.Pattern.compile(
      "\\b(it|its|this|that|these|those|they|them|he|she|one|ones|above|previous|earlier|same|more|another|else|again|simpler|example)\\b",
      java.util.regex.Pattern.CASE_INSENSITIVE);

  /** True when a question probably cannot be searched on its own ("what about the second one?"). */
  static boolean looksLikeFollowUp(String question, List<Turn> history) {
    if (history == null || history.isEmpty() || question == null) return false;
    int words = question.strip().split("\\s+").length;
    return words <= 6 || (words <= 14 && FOLLOW_UP.matcher(question).find());
  }

  /**
   * Rewrites a follow-up question into a standalone search query using the recent conversation,
   * so retrieval finds the right course content. Returns the original question when it already
   * stands alone or the model is unavailable.
   */
  public String standaloneQuery(String question, List<Turn> history) {
    if (!looksLikeFollowUp(question, history)) return question;
    StringBuilder convo = new StringBuilder();
    List<Turn> recent = history.subList(Math.max(0, history.size() - 4), history.size());
    for (Turn t : recent) {
      convo.append("llm".equals(t.role()) ? "Assistant: " : "Student: ").append(abbreviate(t.content(), 500).strip()).append('\n');
    }
    String prompt = """
        Rewrite the student's last message as one standalone search query that names the topic
        explicitly, using the conversation for context. Reply with only the query, no quotes.

        Conversation:
        %sStudent's last message: %s

        Standalone query:""".formatted(convo, question);
    String rewritten = generateText(prompt, null);
    if (rewritten == null) return question;
    rewritten = rewritten.strip().replaceAll("^[\"'`]+|[\"'`]+$", "");
    return rewritten.isBlank() || rewritten.length() > 300 ? question : rewritten + " " + question;
  }

  static final String NO_SOURCES_ANSWER = "No approved course materials are available yet for this subject. " +
      "Please ask your teacher to upload and approve the syllabus content before using the AI assistant.";
  static final String MODEL_UNAVAILABLE_ANSWER =
      "I could not reach the AI model right now. Please try again in a moment or ask your teacher.";

  /**
   * Same as {@link #answerStudentQuestion} but hands each piece of the answer to {@code onToken}
   * as the model produces it (when {@code onToken} is non-null). Returns the complete answer,
   * including the cited-sources footer, which is also passed to {@code onToken} at the end.
   */
  public String streamStudentAnswer(String question, String subjectTitle,
      List<RetrievalService.Retrieved> sources, List<Turn> history, java.util.function.Consumer<String> onToken) {
    return streamStudentAnswer(question, subjectTitle, sources, history, null, onToken);
  }

  /**
   * As above, with {@code coaching}: private notes about the asker and the teaching mode to use
   * (see {@link AssistantCoach}). Null or blank means a plain answer.
   */
  public String streamStudentAnswer(String question, String subjectTitle,
      List<RetrievalService.Retrieved> sources, List<Turn> history, String coaching,
      java.util.function.Consumer<String> onToken) {
    java.util.function.Consumer<String> sink = onToken == null ? t -> {} : onToken;
    if (sources == null || sources.isEmpty()) {
      sink.accept(NO_SOURCES_ANSWER);
      return NO_SOURCES_ANSWER;
    }
    String prompt = answerPrompt(question, subjectTitle, sources, history, coaching);
    String answer = onToken == null ? generateText(prompt, null) : streamText(prompt, sink);
    if (answer == null || answer.isBlank()) {
      sink.accept(MODEL_UNAVAILABLE_ANSWER);
      return MODEL_UNAVAILABLE_ANSWER;
    }
    String footer = sourcesFooter(answer, sources);
    if (!footer.isEmpty()) sink.accept(footer);
    return answer.strip() + footer;
  }

  private String answerPrompt(String question, String subjectTitle,
      List<RetrievalService.Retrieved> sources, List<Turn> history, String coaching) {

    StringBuilder context = new StringBuilder();
    for (int i = 0; i < sources.size(); i++) {
      RetrievalService.Retrieved s = sources.get(i);
      context.append("[").append(i + 1).append("] ")
          .append("material".equals(s.sourceType()) ? "Course material: " : "Syllabus: ")
          .append(s.sourceTitle()).append('\n')
          .append(s.content().strip()).append("\n\n");
    }

    StringBuilder conversation = new StringBuilder();
    if (history != null) {
      List<Turn> recent = history.subList(Math.max(0, history.size() - HISTORY_TURNS), history.size());
      for (Turn turn : recent) {
        conversation.append("llm".equals(turn.role()) ? "Assistant: " : "Student: ")
            .append(abbreviate(turn.content(), 800).strip()).append('\n');
      }
    }

    String prompt = """
        You are a friendly, precise teaching assistant for the course "%s".

        Answer the student's question using the numbered course sources below.
        - Base your answer on the sources and cite them inline like [1] or [2][3].
        - You may add brief general explanations or examples to make a concept clearer,
          but keep them consistent with the sources and do not cite them.
        - If the sources do not cover the question at all, say "This topic is not covered in the
          approved course materials" and, if relevant, name the closest unit that is covered.
        - Keep answers focused: a short explanation, then bullet points or steps if helpful.
          Use Markdown formatting.

        Course sources:
        %s
        """.formatted(subjectTitle != null ? subjectTitle : "Unknown Course", context.toString().strip())
        + (coaching == null || coaching.isBlank() ? "" : "\nAbout the person asking (private, use to adapt your teaching):\n" + coaching.strip() + "\n")
        + (conversation.isEmpty() ? "" : "\nConversation so far:\n" + conversation)
        + "\nStudent question:\n" + question + "\n\nAnswer:";
    return prompt;
  }

  /**
   * Generates text, passing chunks to {@code sink} as they arrive (Gemini SSE or Ollama NDJSON).
   * If streaming fails before anything was sent, falls back to a normal request and sends the
   * whole answer at once. Returns the full text, or null when no model answered.
   */
  private String streamText(String prompt, java.util.function.Consumer<String> sink) {
    StringBuilder out = new StringBuilder();
    try {
      if (hasGemini()) {
        Map<String, Object> request = Map.of(
            "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
            "generationConfig", Map.of("temperature", 0.3, "maxOutputTokens", 8192));
        geminiRestClient.post()
            .uri("/v1beta/models/" + geminiModel() + ":streamGenerateContent?alt=sse")
            .header("x-goog-api-key", properties.geminiApiKey())
            .contentType(MediaType.APPLICATION_JSON)
            .body(request)
            .exchange((req, res) -> {
              if (res.getStatusCode().isError()) throw new IllegalStateException("Gemini HTTP " + res.getStatusCode().value());
              readLines(res.getBody(), line -> {
                if (!line.startsWith("data:")) return;
                JsonNode candidates = MAPPER.readTree(line.substring(5).strip()).path("candidates");
                if (candidates.isArray() && !candidates.isEmpty()) emit(geminiText(candidates.get(0)), out, sink);
              });
              return null;
            });
      } else {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("model", properties.ollamaModel());
        request.put("prompt", prompt);
        request.put("stream", true);
        request.put("options", Map.of("num_ctx", OLLAMA_NUM_CTX));
        restClient.post().uri("/api/generate")
            .contentType(MediaType.APPLICATION_JSON)
            .body(request)
            .exchange((req, res) -> {
              if (res.getStatusCode().isError()) throw new IllegalStateException("Ollama HTTP " + res.getStatusCode().value());
              readLines(res.getBody(), line -> {
                if (line.isBlank()) return;
                JsonNode node = MAPPER.readTree(line);
                if (node.has("error")) throw new IllegalStateException(node.path("error").asText());
                emit(node.path("response").asText(""), out, sink);
              });
              return null;
            });
      }
    } catch (Exception e) {
      log.warn("Streaming generation failed after {} chars: {}", out.length(), abbreviate(e.getMessage(), 300));
      if (out.isEmpty()) {
        String whole = generateText(prompt, null);
        if (whole != null) sink.accept(whole);
        return whole;
      }
    }
    return out.isEmpty() ? null : out.toString();
  }

  private static void emit(String piece, StringBuilder out, java.util.function.Consumer<String> sink) {
    if (piece == null || piece.isEmpty()) return;
    out.append(piece);
    sink.accept(piece);
  }

  private interface LineHandler { void handle(String line) throws Exception; }

  private static void readLines(java.io.InputStream body, LineHandler handler) throws java.io.IOException {
    try (var reader = new java.io.BufferedReader(new java.io.InputStreamReader(body, java.nio.charset.StandardCharsets.UTF_8))) {
      String line;
      while ((line = reader.readLine()) != null) {
        try {
          handler.handle(line);
        } catch (RuntimeException | java.io.IOException e) {
          throw e;
        } catch (Exception e) {
          throw new IllegalStateException(e);
        }
      }
    }
  }

  /** Lists the sources the answer actually cited, so students can find them in the course. */
  static String sourcesFooter(String answer, List<RetrievalService.Retrieved> sources) {
    java.util.LinkedHashSet<String> cited = new java.util.LinkedHashSet<>();
    java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\[(\\d{1,2})]").matcher(answer);
    while (m.find()) {
      int n = Integer.parseInt(m.group(1));
      if (n >= 1 && n <= sources.size()) {
        cited.add("[" + n + "] " + sources.get(n - 1).sourceTitle());
      }
    }
    return cited.isEmpty() ? "" : "\n\n**Sources:** " + String.join(" · ", cited);
  }

  /**
   * Turns class understanding analytics into concrete teaching recommendations.
   * Returns JSON {@code {"summary": "...", "recommendations": [{"topic","issue","action"}]}},
   * or null when the model is unavailable. No student names are sent to the model.
   */
  public JsonNode teachingInsights(String subjectTitle, String analyticsReport, List<RetrievalService.Retrieved> syllabusContext) {
    StringBuilder context = new StringBuilder();
    for (RetrievalService.Retrieved r : syllabusContext) {
      context.append("- ").append(r.sourceTitle()).append(": ").append(abbreviate(r.content().replace('\n', ' '), 400)).append('\n');
    }
    String prompt = """
        You are an experienced instructional coach helping the teacher of "%s".
        Below is anonymised data on how well students say they understand each topic
        (scores from 1 = lost to 5 = mastered), plus the relevant parts of the syllabus.

        Write practical, specific recommendations for the next few classes. Prioritise the
        weakest topics with the most responses, use the students' notes and tags to find the
        likely misconception, and suggest a concrete classroom activity, example or check for each.

        Output ONLY valid JSON with this schema:
        {
          "summary": "<two sentences on the overall state of the class>",
          "recommendations": [
            {"topic": "<topic name>", "issue": "<likely difficulty, one sentence>", "action": "<what to do in class, one or two sentences>"}
          ]
        }
        Give between 2 and 5 recommendations.

        Class data:
        %s

        Relevant syllabus:
        %s
        """.formatted(subjectTitle == null ? "this course" : subjectTitle, analyticsReport,
        context.isEmpty() ? "(no approved syllabus yet)" : context.toString());
    LlmJson result = generateJson(prompt);
    if (result.json() == null) {
      log.warn("Teaching insights generation failed: {}", result.error());
      return null;
    }
    return result.json();
  }

  /**
   * Writes a multiple-choice practice quiz on {@code topic}, grounded in the subject's course
   * sources. Returns {@code {"questions":[{"question","options":[4],"answerIndex","explanation"}]}}
   * or null when the model is unavailable or its output is unusable.
   */
  public JsonNode generateQuiz(String subjectTitle, String topic, List<RetrievalService.Retrieved> sources, int count) {
    return generateQuiz(subjectTitle, topic, sources, count, null, List.of());
  }

  /**
   * Adaptive variant: {@code difficulty} ("foundational", "intermediate" or "challenging", may be
   * null) tunes the questions to the student's level, and {@code missed} lists earlier questions the
   * student got wrong so the new quiz tests those ideas again from a different angle.
   */
  public JsonNode generateQuiz(String subjectTitle, String topic, List<RetrievalService.Retrieved> sources, int count,
      String difficulty, List<String> missed) {
    StringBuilder context = new StringBuilder();
    for (int i = 0; i < sources.size(); i++) {
      RetrievalService.Retrieved r = sources.get(i);
      context.append("[").append(i + 1).append("] ").append(r.sourceTitle()).append('\n')
          .append(abbreviate(r.content().strip(), 1_500)).append("\n\n");
    }
    String prompt = """
        You are writing a short practice quiz for a student in the course "%s".
        Topic: %s

        Write exactly %d multiple-choice questions that check real understanding of this topic
        (concepts, reasoning, applying a formula or definition), not trivia about the syllabus itself.
        Base every question on the course sources below. %s
        Each question has exactly 4 options, one of them correct. Make the wrong options plausible
        (common misconceptions). Vary the position of the correct option.

        Output ONLY valid JSON with this schema:
        {
          "questions": [
            {
              "question": "<question text>",
              "options": ["<A>", "<B>", "<C>", "<D>"],
              "answerIndex": <0-3, index of the correct option>,
              "explanation": "<one or two sentences on why it is correct>"
            }
          ]
        }

        Course sources:
        %s
        """.formatted(subjectTitle == null ? "this course" : subjectTitle, topic, count, levelInstruction(difficulty, missed),
        context.isEmpty() ? "(no course sources available)" : context.toString().strip());
    LlmJson result = generateJson(prompt);
    if (result.json() == null) {
      log.warn("Quiz generation failed: {}", result.error());
      return null;
    }
    return result.json();
  }

  /**
   * Flashcards plus a short summary. {@code material} is the text to learn from: retrieved course
   * sources or the student's own notes.
   */
  public JsonNode generateFlashcards(String subjectTitle, String topic, String material, int count) {
    String prompt = """
        You are helping a student in the course "%s" revise the topic: %s

        From the material below, write a short summary (3 to 5 sentences) and exactly %d flashcards.
        Each flashcard tests ONE idea: the front is a clear question or term, the back is a concise
        answer (at most two sentences). Use only the material; do not invent facts.

        Output ONLY valid JSON with this schema:
        {
          "summary": "<3-5 sentence summary>",
          "cards": [ { "front": "<question or term>", "back": "<answer>" } ]
        }

        Material:
        %s
        """.formatted(subjectTitle == null ? "this course" : subjectTitle, topic, count, material);
    LlmJson result = generateJson(prompt);
    if (result.json() == null) {
      log.warn("Flashcard generation failed: {}", result.error());
      return null;
    }
    return result.json();
  }

  static String levelInstruction(String difficulty, List<String> missed) {
    StringBuilder sb = new StringBuilder();
    if ("foundational".equals(difficulty)) {
      sb.append("The student is struggling with this topic: keep the questions foundational (definitions, one-step reasoning) and make the explanations teach the idea.");
    } else if ("challenging".equals(difficulty)) {
      sb.append("The student mostly understands this topic: make the questions challenging (multi-step reasoning, edge cases, applying the idea to a new situation).");
    } else if ("intermediate".equals(difficulty)) {
      sb.append("The student partly understands this topic: use medium-difficulty questions that apply the ideas.");
    } else {
      sb.append("Mix easy and harder questions.");
    }
    if (missed != null && !missed.isEmpty()) {
      sb.append(" The student previously got these questions wrong; test the same underlying ideas again from a different angle, without repeating the wording:");
      for (String q : missed) sb.append("\n          - ").append(q.length() > 200 ? q.substring(0, 200) : q);
    }
    return sb.toString();
  }

  /** Largest file sent inline to a vision model (Gemini's inline request limit is 20 MB). */
  static final int MAX_VISION_BYTES = 15 * 1024 * 1024;

  /**
   * Reads the text in a scanned PDF or an image (photo of a syllabus, handwritten notes, slides)
   * with a vision model: Gemini when configured, otherwise an Ollama vision model if one is set.
   * Returns null when no vision model is available or the call fails.
   */
  public String transcribeDocument(byte[] data, String mimeType) {
    if (data == null || data.length == 0 || data.length > MAX_VISION_BYTES) return null;
    String prompt = """
        Transcribe all the text in this document exactly as written, in reading order.
        Keep headings, numbered units/modules, lists and tables (as Markdown tables).
        Describe any diagram or figure in one short line in square brackets.
        Output only the transcription, with no commentary.
        """;
    String base64 = java.util.Base64.getEncoder().encodeToString(data);
    if (hasGemini()) {
      try {
        Map<String, Object> request = Map.of(
            "contents", List.of(Map.of("parts", List.of(
                Map.of("inline_data", Map.of("mime_type", mimeType, "data", base64)),
                Map.of("text", prompt)))),
            "generationConfig", Map.of("temperature", 0.0, "maxOutputTokens", GEMINI_MAX_OUTPUT_TOKENS));
        String body = bodyText(geminiRestClient.post()
            .uri("/v1beta/models/" + geminiModel() + ":generateContent")
            .header("x-goog-api-key", properties.geminiApiKey())
            .contentType(MediaType.APPLICATION_JSON)
            .body(request)
            .retrieve()
            .body(byte[].class));
        JsonNode candidates = body == null ? null : MAPPER.readTree(body).path("candidates");
        if (candidates != null && candidates.isArray() && !candidates.isEmpty()) {
          String text = geminiText(candidates.get(0)).strip();
          if (!text.isEmpty()) return text;
        }
      } catch (Exception e) {
        log.warn("Gemini transcription failed: {}", abbreviate(e.getMessage(), 300));
      }
    }
    String visionModel = properties.ollamaVisionModel();
    if (visionModel != null && !visionModel.isBlank() && mimeType.startsWith("image/")) {
      try {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("model", visionModel);
        request.put("prompt", prompt);
        request.put("images", List.of(base64));
        request.put("stream", false);
        JsonNode response = restClient.post().uri("/api/generate")
            .contentType(MediaType.APPLICATION_JSON).body(request).retrieve().body(JsonNode.class);
        String text = response == null ? "" : response.path("response").asText("").strip();
        if (!text.isEmpty()) return text;
      } catch (Exception e) {
        log.warn("Ollama vision transcription failed: {}", abbreviate(e.getMessage(), 300));
      }
    }
    return null;
  }

  public boolean hasGemini() {
    return properties.geminiApiKey() != null && !properties.geminiApiKey().isBlank();
  }

  /** Quick health check — checks Gemini API key presence or pings Ollama's /api/tags endpoint. */
  public boolean isAvailable() {
    if (hasGemini()) {
      return true;
    }
    try {
      restClient.get().uri("/api/tags").retrieve().body(JsonNode.class);
      return true;
    } catch (Exception e) {
      log.warn("Ollama health check failed: {}", e.getMessage());
      return false;
    }
  }

  // -------------------------------------------------------------------------
  // Core LLM methods (Gemini + Ollama hybrid)
  // -------------------------------------------------------------------------

  /** Result of a JSON generation call: parsed JSON on success, otherwise an error reason. */
  record LlmJson(String raw, JsonNode json, String error) {
    static LlmJson ok(String raw, JsonNode json) { return new LlmJson(raw, json, null); }
    static LlmJson fail(String raw, String error) { return new LlmJson(raw, null, error); }
  }

  /** Generates structured JSON using Gemini (if configured, falling back to Ollama) or Ollama. */
  private LlmJson generateJson(String prompt) {
    if (hasGemini()) {
      LlmJson gemini = generateGeminiJson(prompt);
      if (gemini.json() != null) return gemini;
      if (!ollamaConfigured()) return gemini;
      log.warn("Gemini JSON generation failed: {}. Trying Ollama.", gemini.error());
      LlmJson ollama = generateOllamaJson(prompt);
      if (ollama.json() != null) return ollama;
      return LlmJson.fail(gemini.raw() != null ? gemini.raw() : ollama.raw(),
          "Gemini: " + gemini.error() + " | Ollama: " + ollama.error());
    }
    return generateOllamaJson(prompt);
  }

  private String generateText(String prompt, String fallback) {
    if (hasGemini()) {
      return generateGeminiText(prompt, fallback);
    }
    return generateOllamaText(prompt, fallback);
  }

  /** Ollama counts as configured unless it is the untouched localhost default in production. */
  private boolean ollamaConfigured() {
    String url = properties.ollamaUrl();
    if (url == null || url.isBlank()) return false;
    boolean local = url.contains("localhost") || url.contains("127.0.0.1");
    return !(local && properties.isProduction());
  }

  private String geminiModel() {
    return properties.geminiModel() != null && !properties.geminiModel().isBlank()
        ? properties.geminiModel()
        : DEFAULT_GEMINI_MODEL;
  }

  /** Decodes a response body as UTF-8 regardless of the Content-Type the server sent. */
  private static String bodyText(byte[] bytes) {
    return bytes == null ? null : new String(bytes, java.nio.charset.StandardCharsets.UTF_8);
  }

  private String geminiFallbackModel() {
    String m = properties.geminiFallbackModel();
    return m == null || m.isBlank() || m.strip().equals(geminiModel()) ? null : m.strip();
  }

  /**
   * Calls Gemini, retrying a few times with a short pause when it is overloaded (429/503) and
   * then trying the fallback model. Other errors are not retried. Worst case adds a few seconds
   * of waiting, so it composes safely with any job-level retry.
   */
  private JsonNode callGemini(String prompt, Map<String, Object> generationConfig) throws Exception {
    List<String> models = new java.util.ArrayList<>();
    models.add(geminiModel());
    if (geminiFallbackModel() != null) models.add(geminiFallbackModel());
    Exception last = null;
    for (String model : models) {
      for (int attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
        try {
          JsonNode response = callGeminiModel(model, prompt, generationConfig);
          if (!model.equals(models.get(0))) log.info("Gemini fallback model {} answered", model);
          return response;
        } catch (Exception e) {
          if (!isOverload(e)) {
            if (last == null) throw e;
            // The fallback model itself failed (e.g. unknown model name): say so loudly, but keep
            // reporting the original overload so the user sees "busy" rather than a confusing 404.
            log.error("Gemini fallback model '{}' failed with a non-overload error, so it was not used. "
                + "Check GEMINI_FALLBACK_MODEL is a valid model name: {}", model, abbreviate(e.getMessage(), 200));
            throw last;
          }
          last = e;
          log.warn("Gemini model {} overloaded (attempt {}): {}", model, attempt + 1, abbreviate(e.getMessage(), 120));
          if (attempt < retryDelaysMs.length) Thread.sleep(retryDelaysMs[attempt]);
        }
      }
    }
    throw last;
  }

  /**
   * Calls Gemini and returns a response envelope shaped like generateContent's. It uses the
   * streaming endpoint and reassembles the chunks, so a long generation keeps the connection
   * busy instead of sitting idle (idle connections get dropped or time out on hosted platforms).
   */
  private JsonNode callGeminiModel(String model, String prompt, Map<String, Object> generationConfig) throws Exception {
    Map<String, Object> request = Map.of(
        "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
        "generationConfig", generationConfig
    );
    StringBuilder text = new StringBuilder();
    String[] finish = {""};
    String[] blocked = {""};
    boolean[] sawCandidate = {false};
    geminiRestClient.post()
        .uri("/v1beta/models/" + model + ":streamGenerateContent?alt=sse")
        .header("x-goog-api-key", properties.geminiApiKey())
        .contentType(MediaType.APPLICATION_JSON)
        .body(request)
        .exchange((req, res) -> {
          if (res.getStatusCode().isError()) {
            String err = new String(res.getBody().readNBytes(2_000), java.nio.charset.StandardCharsets.UTF_8);
            throw new GeminiHttpException(res.getStatusCode().value(), "Gemini HTTP " + res.getStatusCode().value() + ": " + abbreviate(err, 300));
          }
          readLines(res.getBody(), line -> {
            if (!line.startsWith("data:")) return;
            JsonNode node = MAPPER.readTree(line.substring(5).strip());
            String block = node.path("promptFeedback").path("blockReason").asText("");
            if (!block.isBlank()) blocked[0] = block;
            JsonNode candidates = node.path("candidates");
            if (candidates.isArray() && !candidates.isEmpty()) {
              sawCandidate[0] = true;
              text.append(geminiText(candidates.get(0)));
              String reason = candidates.get(0).path("finishReason").asText("");
              if (!reason.isBlank()) finish[0] = reason;
            }
          });
          return null;
        });
    var root = MAPPER.createObjectNode();
    if (!blocked[0].isBlank()) root.putObject("promptFeedback").put("blockReason", blocked[0]);
    if (sawCandidate[0]) {
      var candidate = root.putArray("candidates").addObject();
      candidate.putObject("content").putArray("parts").addObject().put("text", text.toString());
      candidate.put("finishReason", finish[0]);
    }
    return root;
  }

  /** A non-2xx reply from Gemini, kept as its own type so overload (429/503) can be retried. */
  static final class GeminiHttpException extends IllegalStateException {
    final int status;
    GeminiHttpException(int status, String message) { super(message); this.status = status; }
    boolean isOverload() { return status == 429 || status == 503; }
  }

  /** True when the failure is Gemini being busy (as opposed to a bad request or a bug). */
  static boolean isOverload(Throwable e) {
    for (Throwable t = e; t != null; t = t.getCause()) {
      if (t instanceof GeminiHttpException g && g.isOverload()) return true;
    }
    return false;
  }

  /** Message with the root cause appended, so failures like timeouts are identifiable. */
  static String describe(Throwable e) {
    Throwable root = e;
    while (root.getCause() != null && root.getCause() != root) root = root.getCause();
    String msg = e.getClass().getSimpleName() + ": " + e.getMessage();
    return root == e ? msg : msg + " [cause: " + root.getClass().getSimpleName() + ": " + root.getMessage() + "]";
  }

  /** Concatenates all text parts of the first candidate (Gemini can split output across parts). */
  private static String geminiText(JsonNode candidate) {
    StringBuilder sb = new StringBuilder();
    for (JsonNode part : candidate.path("content").path("parts")) {
      if (part.path("thought").asBoolean(false)) continue;
      sb.append(part.path("text").asText(""));
    }
    return sb.toString();
  }

  private LlmJson generateGeminiJson(String prompt) {
    try {
      Map<String, Object> generationConfig = Map.of(
          "temperature", 0.1,
          "maxOutputTokens", GEMINI_MAX_OUTPUT_TOKENS,
          "responseMimeType", "application/json"
      );
      JsonNode response = callGemini(prompt, generationConfig);
      JsonNode candidates = response.path("candidates");
      if (!candidates.isArray() || candidates.isEmpty()) {
        String blocked = response.path("promptFeedback").path("blockReason").asText("");
        return LlmJson.fail(null, blocked.isBlank() ? "Gemini returned no candidates" : "Gemini blocked the prompt: " + blocked);
      }
      JsonNode candidate = candidates.get(0);
      String raw = geminiText(candidate);
      String finishReason = candidate.path("finishReason").asText("");
      if ("MAX_TOKENS".equals(finishReason)) {
        return LlmJson.fail(raw, "Gemini output hit the token limit before finishing");
      }
      if (raw.isBlank()) {
        return LlmJson.fail(null, "Gemini returned an empty response (finishReason=" + finishReason + ")");
      }
      JsonNode json = parseLlmJson(raw);
      if (json == null) return LlmJson.fail(raw, "Gemini output was not valid JSON");
      log.info("Extracted JSON via Gemini model {}", geminiModel());
      return LlmJson.ok(raw, json);
    } catch (Exception e) {
      if (isOverload(e)) return LlmJson.fail(null, BUSY_MESSAGE);
      return LlmJson.fail(null, "Gemini request failed (model " + geminiModel() + "): " + abbreviate(describe(e), 400));
    }
  }

  private String generateGeminiText(String prompt, String fallback) {
    try {
      JsonNode response = callGemini(prompt, Map.of("temperature", 0.3, "maxOutputTokens", 8192));
      JsonNode candidates = response.path("candidates");
      if (!candidates.isArray() || candidates.isEmpty()) {
        return generateOllamaText(prompt, fallback);
      }
      String text = geminiText(candidates.get(0));
      return text.isBlank() ? generateOllamaText(prompt, fallback) : text;
    } catch (Exception e) {
      log.warn("Gemini text generation failed (falling back to Ollama or default): {}", e.getMessage());
      return generateOllamaText(prompt, fallback);
    }
  }

  private LlmJson generateOllamaJson(String prompt) {
    try {
      Map<String, Object> options = new LinkedHashMap<>();
      options.put("num_ctx", OLLAMA_NUM_CTX);
      options.put("num_predict", OLLAMA_NUM_PREDICT);
      options.put("temperature", 0.1);

      Map<String, Object> request = new LinkedHashMap<>();
      request.put("model", properties.ollamaModel());
      request.put("prompt", prompt);
      request.put("stream", false);
      request.put("format", "json");
      request.put("options", options);

      String responseBody = bodyText(restClient.post()
          .uri("/api/generate")
          .contentType(MediaType.APPLICATION_JSON)
          .body(request)
          .retrieve()
          .body(byte[].class));

      if (responseBody == null || responseBody.isBlank()) {
        return LlmJson.fail(null, "Ollama returned an empty response");
      }
      JsonNode responseNode = MAPPER.readTree(responseBody);
      if (responseNode.has("error")) {
        return LlmJson.fail(null, "Ollama error: " + responseNode.path("error").asText());
      }
      String raw = responseNode.path("response").asText("");
      if ("length".equals(responseNode.path("done_reason").asText(""))) {
        return LlmJson.fail(raw, "Ollama output hit the token limit before finishing");
      }
      if (raw.isBlank()) return LlmJson.fail(null, "Ollama returned an empty response");
      JsonNode json = parseLlmJson(raw);
      if (json == null) return LlmJson.fail(raw, "Ollama output was not valid JSON");
      return LlmJson.ok(raw, json);
    } catch (Exception e) {
      return LlmJson.fail(null, "Ollama request failed: " + abbreviate(describe(e), 400));
    }
  }

  /** Parses model output as JSON, tolerating markdown code fences or text around the object. */
  static JsonNode parseLlmJson(String raw) {
    if (raw == null) return null;
    String s = raw.strip();
    if (s.startsWith("```")) {
      s = s.replaceFirst("^```[a-zA-Z]*\\s*", "").replaceFirst("\\s*```\\s*$", "");
    }
    try {
      JsonNode node = MAPPER.readTree(s);
      if (node != null && node.isObject()) return node;
    } catch (Exception ignored) {
      // try extracting the outermost object below
    }
    int start = s.indexOf('{');
    int end = s.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
      JsonNode node = MAPPER.readTree(s.substring(start, end + 1));
      return node != null && node.isObject() ? node : null;
    } catch (Exception e) {
      return null;
    }
  }

  private String generateOllamaText(String prompt, String fallback) {
    try {
      Map<String, Object> options = new LinkedHashMap<>();
      options.put("num_ctx", OLLAMA_NUM_CTX);

      Map<String, Object> request = new LinkedHashMap<>();
      request.put("model", properties.ollamaModel());
      request.put("prompt", prompt);
      request.put("stream", false);
      request.put("options", options);

      JsonNode response = restClient.post()
          .uri("/api/generate")
          .contentType(MediaType.APPLICATION_JSON)
          .body(request)
          .retrieve()
          .body(JsonNode.class);

      String generated = response == null ? null : response.path("response").asText(null);
      return generated == null || generated.isBlank() ? fallback : generated;

    } catch (Exception e) {
      log.warn("Ollama text generation failed (using fallback): {}", e.getMessage());
      return fallback;
    }
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  /** Improvement 5: clean fallback that matches the flattened modules-only schema. */
  private String fallbackSyllabusJson(String syllabusText) {
    String summary = abbreviate(
        syllabusText == null || syllabusText.isBlank() ? "Uploaded syllabus" : syllabusText, 700);
    return """
        {
          "modules": [
            {
              "title": "Uploaded Syllabus — Pending Review",
              "weightagePercent": 100,
              "topics": ["Initial syllabus analysis"],
              "learningObjectives": ["Review uploaded syllabus", "Identify key learning needs"],
              "summary": %s,
              "suggestedResources": ["Teacher review required before publishing generated material"]
            }
          ]
        }
        """.formatted(quote(summary));
  }

  private String quote(String value) {
    try {
      return MAPPER.writeValueAsString(value);
    } catch (Exception e) {
      return "\"\"";
    }
  }

  private String abbreviate(String value, int max) {
    if (value == null) return "";
    return value.length() <= max ? value : value.substring(0, max);
  }

  // -------------------------------------------------------------------------
  // Record types
  // -------------------------------------------------------------------------

  /**
   * Improvement 6: wraps the raw LLM string alongside the normalised JSON so that
   * {@link ContentGenerationService} can persist both independently.
   *
   * @param rawLlmResponse the unmodified string returned by Ollama (may be null on error/fallback)
   * @param contentJson    the validated JSON to store as {@code content_json}
   */
  /**
   * Raw model output plus normalised JSON. {@code errorMessage} is non-null when generation
   * failed and {@code contentJson} holds placeholder content instead.
   */
  public record GeneratedJson(String rawLlmResponse, String contentJson, String errorMessage) {
    static GeneratedJson failed(String raw, String fallbackJson, String reason) {
      return new GeneratedJson(raw, fallbackJson, reason);
    }

    public boolean isFailed() {
      return errorMessage != null;
    }
  }
}
