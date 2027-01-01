package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.quickquery.portal.service.QuestionClusterer.Item;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class QuestionClustererTest {
  private static Item q(String text, boolean answered, float[] v) {
    return new Item(UUID.randomUUID(), text, 1, answered, v);
  }

  @Test
  void lexicalFallbackGroupsRepeatedQuestions() {
    var clusters = QuestionClusterer.cluster(List.of(
        q("How does backpropagation compute gradients?", false, null),
        q("Can someone explain how backpropagation computes the gradients", true, null),
        q("When is the midterm exam?", false, null)));
    assertEquals(1, clusters.size());
    assertEquals(2, clusters.get(0).size());
    assertEquals(1, clusters.get(0).unanswered());
  }

  @Test
  void embeddingsGroupParaphrasesWithNoSharedWords() {
    var clusters = QuestionClusterer.cluster(List.of(
        q("Why does my model overfit?", false, new float[] {1, 0.1f}),
        q("Training accuracy is great but test accuracy is awful, help", false, new float[] {0.95f, 0.15f}),
        q("What is the late policy?", false, new float[] {0, 1})));
    assertEquals(1, clusters.size());
    assertEquals(2, clusters.get(0).questionIds().size());
  }

  @Test
  void biggestClusterFirstAndSingletonsDropped() {
    var clusters = QuestionClusterer.cluster(List.of(
        q("alpha beta gamma delta", true, null), q("alpha beta gamma epsilon", true, null),
        q("one two three four", true, null), q("one two three five", true, null), q("one two three six", true, null),
        q("lonely unrelated query", true, null)));
    assertEquals(2, clusters.size());
    assertTrue(clusters.get(0).size() >= clusters.get(1).size());
  }
}
