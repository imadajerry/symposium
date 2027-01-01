package com.quickquery.portal.data;

import com.quickquery.portal.service.FlashcardScheduler;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Storage for AI flashcard decks and per-card review schedules. */
@Repository
public class FlashcardRepository {
  public record Deck(UUID id, UUID subjectId, UUID userId, String title, String summary, String source,
                     int cardCount, int dueCount, Instant createdAt) {}

  public record Card(UUID id, UUID deckId, String deckTitle, String front, String back, Instant dueAt) {}

  /** A card with the ownership and schedule data needed to review it. */
  public record StoredCard(UUID id, UUID deckId, UUID subjectId, UUID userId, FlashcardScheduler.State state) {}

  private final JdbcTemplate jdbc;

  public FlashcardRepository(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public UUID createDeck(UUID subjectId, UUID userId, String title, String summary, String source, List<String[]> cards) {
    UUID deckId = jdbc.queryForObject("""
        insert into flashcard_decks (subject_id, user_id, title, summary, source)
        values (?, ?, ?, ?, ?) returning id
        """, UUID.class, subjectId, userId, title, summary, source);
    for (String[] card : cards) {
      jdbc.update("insert into flashcards (deck_id, front, back) values (?, ?, ?)", deckId, card[0], card[1]);
    }
    return deckId;
  }

  private static final String DECK_SELECT = """
      select d.id, d.subject_id, d.user_id, d.title, d.summary, d.source, d.created_at,
             (select count(*) from flashcards c where c.deck_id = d.id) as card_count,
             (select count(*) from flashcards c where c.deck_id = d.id and c.due_at <= now()) as due_count
      from flashcard_decks d
      """;

  private static Deck mapDeck(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
    return new Deck(rs.getObject("id", UUID.class), rs.getObject("subject_id", UUID.class),
        rs.getObject("user_id", UUID.class), rs.getString("title"), rs.getString("summary"), rs.getString("source"),
        rs.getInt("card_count"), rs.getInt("due_count"), rs.getTimestamp("created_at").toInstant());
  }

  public List<Deck> decks(UUID subjectId, UUID userId) {
    return jdbc.query(DECK_SELECT + " where d.subject_id = ? and d.user_id = ? order by d.created_at desc",
        FlashcardRepository::mapDeck, subjectId, userId);
  }

  public Optional<Deck> findDeck(UUID deckId) {
    return jdbc.query(DECK_SELECT + " where d.id = ?", FlashcardRepository::mapDeck, deckId).stream().findFirst();
  }

  public List<Card> cards(UUID deckId) {
    return jdbc.query("""
        select c.id, c.deck_id, d.title, c.front, c.back, c.due_at
        from flashcards c join flashcard_decks d on d.id = c.deck_id
        where c.deck_id = ? order by c.created_at, c.id
        """, (rs, n) -> new Card(rs.getObject("id", UUID.class), rs.getObject("deck_id", UUID.class), rs.getString("title"),
        rs.getString("front"), rs.getString("back"), rs.getTimestamp("due_at").toInstant()), deckId);
  }

  /** Cards due now across the student's decks in a subject (optionally one deck), longest-overdue first. */
  public List<Card> due(UUID subjectId, UUID userId, UUID deckId, int limit) {
    return jdbc.query("""
        select c.id, c.deck_id, d.title, c.front, c.back, c.due_at
        from flashcards c join flashcard_decks d on d.id = c.deck_id
        where d.subject_id = ? and d.user_id = ? and c.due_at <= now() and (?::uuid is null or d.id = ?::uuid)
        order by c.due_at limit ?
        """, (rs, n) -> new Card(rs.getObject("id", UUID.class), rs.getObject("deck_id", UUID.class), rs.getString("title"),
        rs.getString("front"), rs.getString("back"), rs.getTimestamp("due_at").toInstant()), subjectId, userId, deckId, deckId, limit);
  }

  public int dueCount(UUID subjectId, UUID userId) {
    Integer n = jdbc.queryForObject("""
        select count(*) from flashcards c join flashcard_decks d on d.id = c.deck_id
        where d.subject_id = ? and d.user_id = ? and c.due_at <= now()
        """, Integer.class, subjectId, userId);
    return n == null ? 0 : n;
  }

  public Optional<StoredCard> findCard(UUID cardId) {
    return jdbc.query("""
        select c.id, c.deck_id, d.subject_id, d.user_id, c.ease, c.interval_days, c.repetitions, c.lapses, c.due_at
        from flashcards c join flashcard_decks d on d.id = c.deck_id where c.id = ?
        """, (rs, n) -> new StoredCard(rs.getObject("id", UUID.class), rs.getObject("deck_id", UUID.class),
        rs.getObject("subject_id", UUID.class), rs.getObject("user_id", UUID.class),
        new FlashcardScheduler.State(rs.getDouble("ease"), rs.getInt("interval_days"), rs.getInt("repetitions"),
            rs.getInt("lapses"), rs.getTimestamp("due_at").toInstant())), cardId).stream().findFirst();
  }

  public void saveReview(UUID cardId, FlashcardScheduler.State state) {
    jdbc.update("""
        update flashcards set ease = ?, interval_days = ?, repetitions = ?, lapses = ?, due_at = ?, last_reviewed_at = now()
        where id = ?
        """, state.ease(), state.intervalDays(), state.repetitions(), state.lapses(),
        java.sql.Timestamp.from(state.dueAt()), cardId);
  }

  public void deleteDeck(UUID deckId) {
    jdbc.update("delete from flashcard_decks where id = ?", deckId);
  }
}
