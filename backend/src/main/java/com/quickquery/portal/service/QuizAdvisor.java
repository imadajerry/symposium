package com.quickquery.portal.service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Decides which topics a student should practise next, from their own understanding check-ins
 * (including past quiz scores). Recent check-ins count more than old ones, so a topic the
 * student has since improved on stops being recommended.
 */
public final class QuizAdvisor {
  private QuizAdvisor() {}

  /** One understanding check-in: score 1 (lost) to 5 (mastered). */
  public record Checkin(String topic, UUID topicId, int score, Instant at) {}

  public record Recommendation(String topic, UUID topicId, double score, int checkins, String difficulty, String reason) {}

  /** Topics scoring at or above this are considered learnt and are not recommended. */
  static final double LEARNT_THRESHOLD = 3.8;
  private static final double[] RECENCY_WEIGHTS = {1.0, 0.7, 0.5, 0.35};

  public static List<Recommendation> recommend(List<Checkin> checkins, int limit) {
    Map<String, List<Checkin>> byTopic = new LinkedHashMap<>();
    for (Checkin c : checkins) {
      if (c.topic() == null || c.topic().isBlank()) continue;
      byTopic.computeIfAbsent(c.topic().strip().toLowerCase(), k -> new ArrayList<>()).add(c);
    }
    List<Recommendation> out = new ArrayList<>();
    for (List<Checkin> entries : byTopic.values()) {
      entries.sort(Comparator.comparing(Checkin::at).reversed());
      double sum = 0, weights = 0;
      for (int i = 0; i < Math.min(entries.size(), RECENCY_WEIGHTS.length); i++) {
        sum += entries.get(i).score() * RECENCY_WEIGHTS[i];
        weights += RECENCY_WEIGHTS[i];
      }
      double score = sum / weights;
      if (score >= LEARNT_THRESHOLD) continue;
      Checkin latest = entries.get(0);
      out.add(new Recommendation(latest.topic().strip(), latest.topicId(), score, entries.size(),
          difficultyFor(score), reasonFor(score, latest.score(), entries.size())));
    }
    out.sort(Comparator.comparingDouble(Recommendation::score));
    return out.size() > limit ? out.subList(0, limit) : out;
  }

  /** Easier questions for topics the student is lost on, harder ones as they improve. */
  static String difficultyFor(double score) {
    if (score < 2.3) return "foundational";
    if (score < 3.3) return "intermediate";
    return "challenging";
  }

  private static String reasonFor(double score, int latest, int checkins) {
    if (latest <= 2) return "You recently marked this as hard.";
    if (checkins > 1 && score < 3) return "Your recent check-ins on this topic are low.";
    return "A little more practice would firm this up.";
  }
}
