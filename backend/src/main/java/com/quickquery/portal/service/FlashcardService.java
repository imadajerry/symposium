package com.quickquery.portal.service;

import com.quickquery.portal.data.FlashcardRepository;
import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.data.QuizRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

/** AI flashcards and short summaries from a topic (course content) or a student's own notes, reviewed on a spaced schedule. */
@Service
public class FlashcardService {
  public static final int DEFAULT_CARDS = 8;
  public static final int MAX_CARDS = 20;
  static final int MAX_NOTES_CHARS = 20_000;

  public record DeckView(FlashcardRepository.Deck deck, List<FlashcardRepository.Card> cards) {}
  public record Reviewed(int intervalDays, Instant dueAt) {}

  private final FlashcardRepository decks;
  private final QuizRepository quizzes;
  private final PortalRepository repository;
  private final RetrievalService retrieval;
  private final OllamaService llm;

  public FlashcardService(FlashcardRepository decks, QuizRepository quizzes, PortalRepository repository,
                          RetrievalService retrieval, OllamaService llm) {
    this.decks = decks;
    this.quizzes = quizzes;
    this.repository = repository;
    this.retrieval = retrieval;
    this.llm = llm;
  }

  /** Makes a deck. With {@code notes} it is built from those; otherwise from the subject's approved content on {@code topic}. */
  public DeckView create(UUID subjectId, UUID userId, String topic, UUID topicId, String notes, Integer count) {
    String cleanTopic = topic == null ? "" : topic.strip();
    String cleanNotes = notes == null ? "" : notes.strip();
    if (cleanTopic.length() > 300) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a shorter topic");
    }
    if (cleanNotes.isEmpty() && cleanTopic.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a topic or paste some notes");
    }
    if (cleanNotes.length() > MAX_NOTES_CHARS) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Those notes are too long. Use up to " + MAX_NOTES_CHARS + " characters.");
    }
    if (topicId != null && !quizzes.topicInSubject(topicId, subjectId)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That topic is not part of this subject");
    }
    int n = count == null ? DEFAULT_CARDS : Math.max(1, Math.min(MAX_CARDS, count));
    String material;
    String source;
    if (!cleanNotes.isEmpty()) {
      material = cleanNotes;
      source = "notes";
    } else {
      List<RetrievalService.Retrieved> sources = retrieval.retrieve(subjectId, cleanTopic);
      if (sources.isEmpty()) {
        throw new ResponseStatusException(HttpStatus.CONFLICT,
            "There is no approved course content for this subject yet. Paste your own notes instead.");
      }
      StringBuilder sb = new StringBuilder();
      for (int i = 0; i < sources.size(); i++) {
        RetrievalService.Retrieved r = sources.get(i);
        String text = r.content().strip();
        sb.append("[").append(i + 1).append("] ").append(r.sourceTitle()).append('\n')
            .append(text.length() > 1_500 ? text.substring(0, 1_500) : text).append("\n\n");
      }
      material = sb.toString().strip();
      source = "topic";
    }
    String title = cleanTopic.isEmpty() ? titleFromNotes(cleanNotes) : cleanTopic;
    String subjectTitle = repository.findSubject(subjectId).map(s -> s.title()).orElse(null);
    JsonNode raw = llm.generateFlashcards(subjectTitle, title, material, n);
    String summary = raw == null ? "" : raw.path("summary").asText("").strip();
    List<String[]> cards = sanitize(raw, n);
    if (cards.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
          "The AI model couldn't write flashcards right now. Please try again in a moment.");
    }
    UUID id = decks.createDeck(subjectId, userId, title, summary, source, cards);
    return view(id);
  }

  public DeckView view(UUID deckId) {
    FlashcardRepository.Deck deck = decks.findDeck(deckId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Deck not found"));
    return new DeckView(deck, decks.cards(deckId));
  }

  public FlashcardRepository.Deck ownedDeck(UUID deckId, UUID userId) {
    FlashcardRepository.Deck deck = decks.findDeck(deckId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Deck not found"));
    if (!deck.userId().equals(userId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This deck belongs to another user");
    }
    return deck;
  }

  public Reviewed review(UUID cardId, UUID userId, String gradeName) {
    FlashcardScheduler.Grade grade;
    try {
      grade = FlashcardScheduler.Grade.parse(gradeName);
    } catch (IllegalArgumentException e) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
    }
    FlashcardRepository.StoredCard card = decks.findCard(cardId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Card not found"));
    if (!card.userId().equals(userId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This card belongs to another user");
    }
    FlashcardScheduler.State next = FlashcardScheduler.review(card.state(), grade, Instant.now());
    decks.saveReview(cardId, next);
    return new Reviewed(next.intervalDays(), next.dueAt());
  }

  static String titleFromNotes(String notes) {
    String firstLine = notes.lines().map(String::strip).filter(l -> !l.isEmpty()).findFirst().orElse("My notes");
    firstLine = firstLine.replaceFirst("^#+\\s*", "");
    return firstLine.length() > 60 ? firstLine.substring(0, 60).strip() + "…" : firstLine;
  }

  /** Keeps cards with a front and a back, drops duplicate fronts, at most {@code max}. */
  static List<String[]> sanitize(JsonNode raw, int max) {
    List<String[]> out = new ArrayList<>();
    if (raw == null) return out;
    JsonNode list = raw.isArray() ? raw : raw.path("cards");
    LinkedHashSet<String> seen = new LinkedHashSet<>();
    for (JsonNode c : list) {
      if (out.size() >= max) break;
      String front = c.path("front").asText("").strip();
      String back = c.path("back").asText("").strip();
      if (front.isEmpty() || back.isEmpty() || !seen.add(front.toLowerCase())) continue;
      out.add(new String[] {front, back});
    }
    return out;
  }
}
