package com.quickquery.portal.service;

import com.quickquery.portal.model.ApiDtos.TopicUnderstanding;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Pure logic that makes the AI assistant aware of who is asking and what they are looking at:
 * the teaching mode to answer in, a short private "about this learner" note for the prompt,
 * one-tap suggestions and follow-up actions. Nothing here touches the database, so callers
 * decide whose data goes in (a student's own ratings, or a teacher's class aggregates).
 */
public final class AssistantCoach {
  private AssistantCoach() {}

  /** A one-tap prompt. {@code mode} may be null (plain question). */
  public record Suggestion(String label, String prompt, String mode) {}

  /** Something the user can tap after an answer, e.g. a practice quiz. */
  public record Action(String type, String label, String topic, UUID topicId) {}

  /** How the assistant should teach, beyond simply answering. Unknown modes are ignored. */
  public static String modeInstruction(String mode) {
    if (mode == null) return "";
    return switch (mode.strip().toLowerCase(Locale.ROOT)) {
      case "simple" -> "Teaching mode: explain very simply, as to a beginner. Short sentences, everyday words, one small analogy. Avoid jargon, or define it the first time.";
      case "example" -> "Teaching mode: give one fully worked example, step by step, then state the general idea in a single sentence.";
      case "hint" -> "Teaching mode: do NOT give the final answer. Give a hint that nudges the student to the next step, then ask them one guiding question.";
      case "summary" -> "Teaching mode: summarise in at most five short bullet points, most important first.";
      case "teach" -> "Teaching mode: for a teacher. Suggest how to explain this in class: a one-line plan, a common misconception and one check-for-understanding question.";
      default -> "";
    };
  }

  public static boolean isKnownMode(String mode) {
    return !modeInstruction(mode).isEmpty();
  }

  /** What the assistant may know about a student: only their own weak topics and the open topic. */
  public static String studentContext(String openTopic, List<QuizAdvisor.Recommendation> weak) {
    StringBuilder sb = new StringBuilder();
    if (openTopic != null && !openTopic.isBlank()) sb.append("The student has the topic \"").append(openTopic.strip()).append("\" open.\n");
    if (weak != null && !weak.isEmpty()) {
      sb.append("Topics this student rated as hard (weakest first): ");
      sb.append(String.join(", ", weak.stream().map(QuizAdvisor.Recommendation::topic).toList())).append(".\n");
      sb.append("Be extra patient on those and connect new ideas to them when it helps; do not mention ratings unless asked.\n");
    }
    return sb.toString();
  }

  /** What the assistant may know about a class: aggregate averages only, never individual students. */
  public static String teacherContext(String openTopic, List<TopicUnderstanding> topics) {
    StringBuilder sb = new StringBuilder("The user is a teacher of this course.\n");
    if (openTopic != null && !openTopic.isBlank()) sb.append("The teacher has the topic \"").append(openTopic.strip()).append("\" open.\n");
    List<TopicUnderstanding> low = lowestTopics(topics, 3);
    if (!low.isEmpty()) {
      sb.append("Class self-ratings (1-5) are lowest on: ");
      sb.append(String.join(", ", low.stream().map(t -> "%s (%.1f)".formatted(t.topic(), t.averageScore())).toList())).append(".\n");
    }
    return sb.toString();
  }

  static List<TopicUnderstanding> lowestTopics(List<TopicUnderstanding> topics, int limit) {
    if (topics == null) return List.of();
    return topics.stream()
        .filter(t -> t.totalEntries() > 0 && t.averageScore() < QuizAdvisor.LEARNT_THRESHOLD)
        .sorted(java.util.Comparator.comparingDouble(TopicUnderstanding::averageScore))
        .limit(limit).toList();
  }

  public static List<Suggestion> studentSuggestions(String openTopic, List<QuizAdvisor.Recommendation> weak) {
    List<Suggestion> out = new ArrayList<>();
    boolean hasTopic = openTopic != null && !openTopic.isBlank();
    if (hasTopic) {
      String t = openTopic.strip();
      out.add(new Suggestion("Explain simply", "Explain \"" + t + "\" simply.", "simple"));
      out.add(new Suggestion("Worked example", "Show me a worked example of \"" + t + "\".", "example"));
      out.add(new Suggestion("Just a hint", "Give me a hint to get started on \"" + t + "\".", "hint"));
    } else {
      if (weak != null && !weak.isEmpty()) {
        String w = weak.get(0).topic();
        out.add(new Suggestion("Help with " + shorten(w), "Explain \"" + w + "\" simply.", "simple"));
      }
      out.add(new Suggestion("Summarise the syllabus", "Summarise this course's syllabus.", "summary"));
      out.add(new Suggestion("How will I be assessed?", "Explain the exam pattern for this course.", null));
    }
    return out;
  }

  public static List<Suggestion> teacherSuggestions(String openTopic, List<TopicUnderstanding> topics) {
    List<Suggestion> out = new ArrayList<>();
    if (openTopic != null && !openTopic.isBlank()) {
      out.add(new Suggestion("How to teach this", "How could I teach \"" + openTopic.strip() + "\" in class?", "teach"));
    }
    List<TopicUnderstanding> low = lowestTopics(topics, 1);
    if (!low.isEmpty()) {
      out.add(new Suggestion("Help with " + shorten(low.get(0).topic()), "My class finds \"" + low.get(0).topic() + "\" hard. How can I teach it better?", "teach"));
    }
    out.add(new Suggestion("Summarise the syllabus", "Summarise this course's syllabus.", "summary"));
    return out;
  }

  /**
   * Follow-ups worth tapping after an answer: a practice quiz on the topic that was open or
   * mentioned in the question, or the student's weakest one. Students only.
   */
  public static List<Action> studentActions(String question, String openTopic, UUID openTopicId,
      List<QuizAdvisor.Recommendation> weak) {
    if (openTopic != null && !openTopic.isBlank()) {
      return List.of(new Action("quiz", "Quiz me on " + shorten(openTopic), openTopic.strip(), openTopicId));
    }
    String q = question == null ? "" : question.toLowerCase(Locale.ROOT);
    if (weak != null) {
      for (QuizAdvisor.Recommendation r : weak) {
        if (q.contains(r.topic().toLowerCase(Locale.ROOT))) {
          return List.of(new Action("quiz", "Quiz me on " + shorten(r.topic()), r.topic(), r.topicId()));
        }
      }
    }
    return List.of();
  }

  private static String shorten(String s) {
    String t = s.strip();
    return t.length() <= 32 ? t : t.substring(0, 31).stripTrailing() + "…";
  }
}
