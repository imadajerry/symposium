package com.quickquery.portal.data;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Storage for class notices/deadlines and the in-app alerts they create. */
@Repository
public class NoticeRepository {

  public record Notice(UUID id, UUID subjectId, String authorName, String title, String body, Instant dueAt, Instant createdAt) {}
  public record Alert(UUID id, UUID subjectId, String subjectTitle, String kind, String message, Instant createdAt, boolean read) {}

  private final JdbcTemplate jdbc;

  public NoticeRepository(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  /** Newest first; deadlines are ordered by the client. */
  public List<Notice> list(UUID subjectId) {
    return jdbc.query("""
        select n.id, n.subject_id, u.name, n.title, n.body, n.due_at, n.created_at
        from notices n join app_users u on u.id = n.author_id
        where n.subject_id = ? order by n.created_at desc limit 100
        """, (rs, i) -> new Notice(
            rs.getObject("id", UUID.class), rs.getObject("subject_id", UUID.class), rs.getString("name"),
            rs.getString("title"), rs.getString("body"),
            rs.getTimestamp("due_at") == null ? null : rs.getTimestamp("due_at").toInstant(),
            rs.getTimestamp("created_at").toInstant()), subjectId);
  }

  public Notice create(UUID subjectId, UUID authorId, String title, String body, Instant dueAt) {
    UUID id = jdbc.queryForObject("""
        insert into notices (subject_id, author_id, title, body, due_at) values (?, ?, ?, ?, ?) returning id
        """, UUID.class, subjectId, authorId, title, body, dueAt == null ? null : java.sql.Timestamp.from(dueAt));
    return list(subjectId).stream().filter(n -> n.id().equals(id)).findFirst().orElseThrow();
  }

  public Optional<UUID> findSubjectId(UUID noticeId) {
    return jdbc.query("select subject_id from notices where id = ?", (rs, i) -> rs.getObject(1, UUID.class), noticeId).stream().findFirst();
  }

  public void delete(UUID noticeId) {
    jdbc.update("delete from notices where id = ?", noticeId);
  }

  /** Alerts everyone in the subject except the author. */
  public void alertSubject(UUID subjectId, UUID exceptUserId, String kind, String message) {
    jdbc.update("""
        insert into alerts (user_id, subject_id, kind, message)
        select user_id, ?, ?, ? from enrollments where subject_id = ? and user_id <> ?
        """, subjectId, kind, message, subjectId, exceptUserId);
  }

  public void alertUser(UUID userId, UUID subjectId, String kind, String message) {
    jdbc.update("insert into alerts (user_id, subject_id, kind, message) values (?, ?, ?, ?)", userId, subjectId, kind, message);
  }

  /** Unread first, then the most recent read ones. */
  public List<Alert> alertsFor(UUID userId) {
    return jdbc.query("""
        select a.id, a.subject_id, s.title, a.kind, a.message, a.created_at, a.read_at is not null as is_read
        from alerts a join subjects s on s.id = a.subject_id
        where a.user_id = ? order by (a.read_at is null) desc, a.created_at desc limit 30
        """, (rs, i) -> new Alert(
            rs.getObject("id", UUID.class), rs.getObject("subject_id", UUID.class), rs.getString("title"),
            rs.getString("kind"), rs.getString("message"), rs.getTimestamp("created_at").toInstant(), rs.getBoolean("is_read")), userId);
  }

  public void markAllRead(UUID userId) {
    jdbc.update("update alerts set read_at = now() where user_id = ? and read_at is null", userId);
  }

  /** Who asked a question (to alert them when it is answered). */
  public Optional<UUID> questionAuthor(UUID questionId) {
    return jdbc.query("select user_id from questions where id = ?", (rs, i) -> rs.getObject(1, UUID.class), questionId).stream().findFirst();
  }
}
