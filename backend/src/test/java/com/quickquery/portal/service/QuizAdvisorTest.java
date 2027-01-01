package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.quickquery.portal.service.QuizAdvisor.Checkin;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class QuizAdvisorTest {
  private static Checkin c(String topic, int score, int daysAgo) {
    return new Checkin(topic, null, score, Instant.parse("2026-12-20T00:00:00Z").minusSeconds(daysAgo * 86_400L));
  }

  @Test
  void weakestTopicComesFirstAndLearntTopicsAreSkipped() {
    var recs = QuizAdvisor.recommend(List.of(c("Backprop", 1, 1), c("Regression", 3, 1), c("Perceptron", 5, 1)), 3);
    assertEquals(2, recs.size());
    assertEquals("Backprop", recs.get(0).topic());
    assertEquals("foundational", recs.get(0).difficulty());
    assertEquals("Regression", recs.get(1).topic());
  }

  @Test
  void recentImprovementOutweighsOldStruggles() {
    var recs = QuizAdvisor.recommend(List.of(c("Backprop", 1, 10), c("Backprop", 2, 6), c("Backprop", 5, 0), c("Backprop", 5, 1)), 3);
    assertTrue(recs.isEmpty(), "recently mastered topic should not be recommended");
  }

  @Test
  void topicNamesMatchIgnoringCase() {
    var recs = QuizAdvisor.recommend(List.of(c("Gradient Descent", 2, 2), c("gradient descent", 2, 1)), 3);
    assertEquals(1, recs.size());
    assertEquals(2, recs.get(0).checkins());
  }

  @Test
  void promptMentionsLevelAndMissedQuestions() {
    String text = OllamaService.levelInstruction("challenging", List.of("What is a gradient?"));
    assertTrue(text.contains("challenging") && text.contains("What is a gradient?"));
    assertTrue(OllamaService.levelInstruction(null, List.of()).contains("Mix easy"));
  }
}
