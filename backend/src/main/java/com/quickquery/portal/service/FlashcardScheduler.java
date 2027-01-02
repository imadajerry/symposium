package com.quickquery.portal.service;

import java.time.Duration;
import java.time.Instant;

/** Spaced-repetition schedule (a simplified SM-2): cards you know come back later, cards you miss come back soon. */
public final class FlashcardScheduler {
  private FlashcardScheduler() {}

  public static final double MIN_EASE = 1.3;

  public enum Grade {
    AGAIN, HARD, GOOD, EASY;

    public static Grade parse(String value) {
      if (value == null) throw new IllegalArgumentException("Choose how well you remembered the card");
      try {
        return valueOf(value.strip().toUpperCase());
      } catch (IllegalArgumentException e) {
        throw new IllegalArgumentException("Unknown grade: " + value);
      }
    }
  }

  /** A card's scheduling state. */
  public record State(double ease, int intervalDays, int repetitions, int lapses, Instant dueAt) {}

  public static State review(State card, Grade grade, Instant now) {
    double ease = card.ease();
    int interval = card.intervalDays();
    int reps = card.repetitions();
    int lapses = card.lapses();
    switch (grade) {
      case AGAIN -> {
        lapses++;
        reps = 0;
        interval = 0;
        ease = Math.max(MIN_EASE, ease - 0.2);
        return new State(ease, 0, 0, lapses, now.plus(Duration.ofMinutes(10)));
      }
      case HARD -> {
        interval = Math.max(1, (int) Math.round(interval * 1.2));
        ease = Math.max(MIN_EASE, ease - 0.15);
      }
      case GOOD -> interval = reps == 0 ? 1 : reps == 1 ? 3 : Math.max(interval + 1, (int) Math.round(interval * ease));
      case EASY -> {
        interval = reps == 0 ? 3 : Math.max(interval + 2, (int) Math.round(interval * ease * 1.3));
        ease += 0.15;
      }
    }
    return new State(ease, interval, reps + 1, lapses, now.plus(Duration.ofDays(interval)));
  }
}
