package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.quickquery.portal.data.ChunkRepository.Chunk;
import com.quickquery.portal.data.ChunkRepository.Source;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class RetrievalTest {
  private static final String SYLLABUS = """
      {"courseTitle":"Machine Learning","overview":"Intro to ML.","prerequisites":["Linear algebra"],
       "modules":[
         {"title":"Unit 1: Regression","topics":["Linear regression","Gradient descent"],"keyTerms":["loss"]},
         {"title":"Unit 2: Neural Networks","topics":["Perceptron","Backpropagation"],"summary":"Deep learning basics."}
       ]}""";

  private static Chunk chunk(String title, String content, float[] vector) {
    return new Chunk("syllabus", UUID.randomUUID(), title, 0, content, vector, vector == null ? null : "m");
  }

  @Test
  void syllabusBecomesOverviewPlusOneChunkPerUnit() {
    List<TextChunker.Piece> pieces = TextChunker.syllabusPieces(SYLLABUS);
    assertEquals(3, pieces.size());
    assertEquals("Course overview", pieces.get(0).label());
    assertTrue(pieces.get(2).text().contains("Backpropagation"));
  }

  @Test
  void materialTextIsChunkedWithOverlapAndShortStubsAreSkipped() {
    String longText = "Sentence about gradients. ".repeat(200);
    List<Chunk> chunks = RetrievalService.buildChunks(List.of(
        new Source("material", UUID.randomUUID(), "Lecture 3", longText),
        new Source("material", UUID.randomUUID(), "Scan", "PDF uploaded: scan.pdf (no extractable text found)")));
    assertTrue(chunks.size() > 3);
    chunks.forEach(c -> assertEquals("Lecture 3", c.sourceTitle()));
    chunks.forEach(c -> assertTrue(c.content().length() <= RetrievalService.CHUNK_SIZE));
  }

  @Test
  void keywordRankingFindsTheRightUnit() {
    List<Chunk> all = List.of(
        chunk("Unit 1: Regression", "Linear regression and gradient descent", null),
        chunk("Unit 2: Neural Networks", "Perceptron and backpropagation in neural networks", null));
    List<RetrievalService.Retrieved> top = RetrievalService.rank("How does backpropagation work?", null, "m", all, 1);
    assertEquals("Unit 2: Neural Networks", top.get(0).sourceTitle());
  }

  @Test
  void semanticScoreCanOutrankKeywords() {
    List<Chunk> all = List.of(
        chunk("A", "nothing in common", new float[] {1, 0}),
        chunk("B", "nothing in common either", new float[] {0, 1}));
    List<RetrievalService.Retrieved> top = RetrievalService.rank("totally different words", new float[] {0.1f, 0.9f}, "m", all, 1);
    assertEquals("B", top.get(0).sourceTitle());
  }

  @Test
  void bm25PrefersRarerMatchingTerms() {
    double[] s = Ranking.bm25("neural networks", List.of("neural networks are layered", "networks of roads", "cooking"));
    assertTrue(s[0] > s[1] && s[1] > s[2]);
  }

  @Test
  void footerListsOnlyCitedSources() {
    List<RetrievalService.Retrieved> sources = List.of(
        new RetrievalService.Retrieved("syllabus", "Unit 1", "x", 1),
        new RetrievalService.Retrieved("material", "Lecture 3", "y", 1));
    assertEquals("\n\n**Sources:** [2] Lecture 3", OllamaService.sourcesFooter("Backprop uses the chain rule [2]. See [9].", sources));
    assertEquals("", OllamaService.sourcesFooter("No citations.", sources));
  }

  @Test
  void diversifySkipsNearDuplicatesInFavourOfAnotherUnit() {
    List<Chunk> all = List.of(
        chunk("Lecture", "backpropagation computes gradients with the chain rule", null),
        chunk("Lecture", "backpropagation computes gradients with the chain rule again", null),
        chunk("Unit 3", "gradients also appear in optimisation methods such as momentum", null));
    List<Integer> picked = RetrievalService.diversify(all, new double[] {1.0, 0.98, 0.8}, "m", 2);
    assertEquals(List.of(0, 2), picked);
  }

  @Test
  void onlyShortOrReferringQuestionsAreRewritten() {
    List<OllamaService.Turn> history = List.of(new OllamaService.Turn("user", "What is backpropagation?"));
    assertTrue(OllamaService.looksLikeFollowUp("explain that more simply", history));
    assertTrue(OllamaService.looksLikeFollowUp("why?", history));
    assertEquals(false, OllamaService.looksLikeFollowUp("How does the perceptron learning rule update weights?", history));
    assertEquals(false, OllamaService.looksLikeFollowUp("why?", List.of()));
  }
}
