package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.quickquery.portal.service.FlashcardScheduler.Grade;
import com.quickquery.portal.service.FlashcardScheduler.State;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class FlashcardTest {
  private static final Instant NOW = Instant.parse("2027-01-01T10:00:00Z");
  private static final State NEW = new State(2.5, 0, 0, 0, NOW);

  @Test
  void goodAnswersSpaceTheCardFurtherApart() {
    State a = FlashcardScheduler.review(NEW, Grade.GOOD, NOW);
    assertEquals(1, a.intervalDays());
    State b = FlashcardScheduler.review(a, Grade.GOOD, NOW);
    assertEquals(3, b.intervalDays());
    State c = FlashcardScheduler.review(b, Grade.GOOD, NOW);
    assertEquals(8, c.intervalDays());
    assertEquals(NOW.plus(Duration.ofDays(8)), c.dueAt());
  }

  @Test
  void missedCardComesBackSoonAndLosesEase() {
    State known = FlashcardScheduler.review(FlashcardScheduler.review(NEW, Grade.GOOD, NOW), Grade.GOOD, NOW);
    State missed = FlashcardScheduler.review(known, Grade.AGAIN, NOW);
    assertEquals(0, missed.repetitions());
    assertEquals(1, missed.lapses());
    assertEquals(NOW.plus(Duration.ofMinutes(10)), missed.dueAt());
    assertTrue(missed.ease() < known.ease());
  }

  @Test
  void easeNeverDropsBelowTheFloorAndEasyGrowsIt() {
    State s = NEW;
    for (int i = 0; i < 20; i++) s = FlashcardScheduler.review(s, Grade.AGAIN, NOW);
    assertEquals(FlashcardScheduler.MIN_EASE, s.ease(), 1e-9);
    assertTrue(FlashcardScheduler.review(NEW, Grade.EASY, NOW).ease() > NEW.ease());
    assertTrue(FlashcardScheduler.review(NEW, Grade.HARD, NOW).intervalDays() >= 1);
  }

  @Test
  void gradeParsingIsForgiving() {
    assertEquals(Grade.GOOD, Grade.parse(" good "));
    org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class, () -> Grade.parse("meh"));
  }

  @Test
  void sanitizeDropsIncompleteAndDuplicateCards() {
    String json = """
        {"summary": "s", "cards": [
          {"front": "What is velocity?", "back": "Speed with direction."},
          {"front": "what is velocity?", "back": "dup"},
          {"front": "", "back": "no front"},
          {"front": "No back", "back": ""},
          {"front": "Define force", "back": "A push or pull."}
        ]}
        """;
    List<String[]> out = FlashcardService.sanitize(new ObjectMapper().readTree(json), 10);
    assertEquals(2, out.size());
    assertEquals("Define force", out.get(1)[0]);
    assertEquals(1, FlashcardService.sanitize(new ObjectMapper().readTree(json), 1).size());
  }

  @Test
  void notesTitleUsesTheFirstLine() {
    assertEquals("Photosynthesis", FlashcardService.titleFromNotes("\n# Photosynthesis\nPlants make sugar."));
  }
}
