package com.quickquery.portal.service;

import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.data.QuizRepository;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** AI practice quizzes: generation from course content, server-side grading, analytics feedback. */
@Service
public class QuizService {
  private static final ObjectMapper MAPPER = new ObjectMapper();
  public static final int DEFAULT_QUESTIONS = 5;
  public static final int MAX_QUESTIONS = 10;

  /** A quiz question with its answer; only {@link #question}/{@link #options} are shown before grading. */
  public record QuizQuestion(String question, List<String> options, int answerIndex, String explanation) {}

  /** What the student sees before answering: no answers or explanations. */
  public record QuizView(UUID id, String topic, List<PublicQuestion> questions) {}
  public record PublicQuestion(String question, List<String> options) {}

  public record QuestionResult(String question, List<String> options, Integer chosenIndex, int answerIndex,
                               boolean correct, String explanation) {}
  public record QuizResult(UUID quizId, String topic, int score, int total, String level, List<QuestionResult> results) {}

  private final QuizRepository quizzes;
  private final PortalRepository repository;
  private final RetrievalService retrieval;
  private final OllamaService llm;

  public QuizService(QuizRepository quizzes, PortalRepository repository, RetrievalService retrieval, OllamaService llm) {
    this.quizzes = quizzes;
    this.repository = repository;
    this.retrieval = retrieval;
    this.llm = llm;
  }

  public QuizView create(UUID subjectId, UUID userId, String topic, UUID topicId, Integer count) {
    String cleanTopic = topic == null ? "" : topic.strip();
    String difficulty = null;
    if (cleanTopic.isEmpty()) {
      // "Quiz me on my weakest topic": choose from the student's own check-ins.
      List<QuizAdvisor.Recommendation> recs = recommend(subjectId, userId);
      if (recs.isEmpty()) {
        throw new ResponseStatusException(HttpStatus.CONFLICT,
            "Rate a few topics first so we know where you need practice, or choose a topic yourself.");
      }
      cleanTopic = recs.get(0).topic();
      topicId = recs.get(0).topicId();
      difficulty = recs.get(0).difficulty();
    }
    if (cleanTopic.length() > 300) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a topic for the quiz");
    }
    if (topicId != null && !quizzes.topicInSubject(topicId, subjectId)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That topic is not part of this subject");
    }
    int n = count == null ? DEFAULT_QUESTIONS : Math.max(1, Math.min(MAX_QUESTIONS, count));
    List<RetrievalService.Retrieved> sources = retrieval.retrieve(subjectId, cleanTopic);
    if (sources.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT,
          "There is no approved course content for this subject yet, so a quiz can't be made.");
    }
    String subjectTitle = repository.findSubject(subjectId).map(s -> s.title()).orElse(null);
    if (difficulty == null) {
      for (QuizAdvisor.Recommendation r : QuizAdvisor.recommend(quizzes.checkins(subjectId, userId), Integer.MAX_VALUE)) {
        if (r.topic().equalsIgnoreCase(cleanTopic)) { difficulty = r.difficulty(); break; }
      }
    }
    JsonNode raw = llm.generateQuiz(subjectTitle, cleanTopic, sources, n, difficulty, missedQuestions(subjectId, userId, cleanTopic));
    List<QuizQuestion> questions = sanitize(raw, n);
    if (questions.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
          "The AI model couldn't write a quiz right now. Please try again in a moment.");
    }
    UUID id = quizzes.create(subjectId, userId, cleanTopic, topicId, MAPPER.writeValueAsString(questions));
    return new QuizView(id, cleanTopic, questions.stream().map(q -> new PublicQuestion(q.question(), q.options())).toList());
  }

  /** Topics this student should practise next, weakest first. */
  public List<QuizAdvisor.Recommendation> recommend(UUID subjectId, UUID userId) {
    return QuizAdvisor.recommend(quizzes.checkins(subjectId, userId), 3);
  }

  /** Stems of questions the student got wrong in recent quizzes on this topic (so new quizzes revisit those ideas). */
  List<String> missedQuestions(UUID subjectId, UUID userId, String topic) {
    List<String> missed = new ArrayList<>();
    for (QuizRepository.PastAttempt past : quizzes.recentAttempts(subjectId, userId, topic, 3)) {
      try {
        JsonNode questions = MAPPER.readTree(past.questionsJson());
        JsonNode answers = MAPPER.readTree(past.answersJson());
        for (int i = 0; i < questions.size(); i++) {
          JsonNode chosen = answers.get(i);
          if (chosen == null || chosen.isNull() || chosen.asInt(-1) != questions.get(i).path("answerIndex").asInt(-2)) {
            missed.add(questions.get(i).path("question").asText(""));
          }
        }
      } catch (Exception ignored) {
        // an unreadable old attempt just doesn't contribute
      }
    }
    return missed.stream().filter(q -> !q.isBlank()).distinct().limit(5).toList();
  }

  /** Grades a quiz once, records the score as an understanding check-in, and reveals the answers. */
  public QuizResult grade(QuizRepository.StoredQuiz quiz, UUID userId, List<Integer> answers) {
    if (!quiz.userId().equals(userId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This quiz belongs to another user");
    }
    if (quizzes.hasAttempt(quiz.id())) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "This quiz has already been submitted. Start a new one to practise again.");
    }
    List<QuizQuestion> questions = MAPPER.readValue(quiz.questionsJson(),
        MAPPER.getTypeFactory().constructCollectionType(List.class, QuizQuestion.class));
    List<QuestionResult> results = new ArrayList<>();
    int score = 0;
    for (int i = 0; i < questions.size(); i++) {
      QuizQuestion q = questions.get(i);
      Integer chosen = answers != null && i < answers.size() ? answers.get(i) : null;
      boolean correct = chosen != null && chosen == q.answerIndex();
      if (correct) score++;
      results.add(new QuestionResult(q.question(), q.options(), chosen, q.answerIndex(), correct, q.explanation()));
    }
    String level = levelFor(score, questions.size());
    quizzes.saveAttempt(quiz.id(), userId, MAPPER.writeValueAsString(answers == null ? List.of() : answers), score, questions.size());
    repository.createUnderstanding(quiz.subjectId(), userId, quiz.topic(), quiz.topicId(), level,
        "Practice quiz: " + score + "/" + questions.size() + " correct", List.of("practice-quiz"));
    return new QuizResult(quiz.id(), quiz.topic(), score, questions.size(), level, results);
  }

  /** Keeps only well-formed questions (4 distinct non-empty options, valid answer), at most {@code max}. */
  static List<QuizQuestion> sanitize(JsonNode raw, int max) {
    List<QuizQuestion> out = new ArrayList<>();
    if (raw == null) return out;
    JsonNode list = raw.isArray() ? raw : raw.path("questions");
    LinkedHashSet<String> seen = new LinkedHashSet<>();
    for (JsonNode q : list) {
      if (out.size() >= max) break;
      String question = q.path("question").asText("").strip();
      List<String> options = new ArrayList<>();
      for (JsonNode o : q.path("options")) options.add(o.asText("").strip());
      int answer = q.path("answerIndex").asInt(-1);
      boolean distinct = options.stream().map(String::toLowerCase).distinct().count() == options.size();
      if (question.isEmpty() || options.size() != 4 || options.stream().anyMatch(String::isEmpty) || !distinct
          || answer < 0 || answer > 3 || !seen.add(question.toLowerCase())) {
        continue;
      }
      out.add(new QuizQuestion(question, List.copyOf(options), answer, q.path("explanation").asText("").strip()));
    }
    return out;
  }

  /** Maps a quiz score onto the five understanding levels used by the class analytics. */
  static String levelFor(int score, int total) {
    double pct = total == 0 ? 0 : (double) score / total;
    if (pct >= 0.9) return "mastered";
    if (pct >= 0.7) return "confident";
    if (pct >= 0.5) return "okay";
    if (pct >= 0.3) return "basic";
    return "lost";
  }
}
