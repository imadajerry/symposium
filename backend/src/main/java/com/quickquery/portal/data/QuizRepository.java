package com.quickquery.portal.data;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Storage for AI practice quizzes and their graded attempts. */
@Repository
public class QuizRepository {

  /** A stored quiz; {@code questionsJson} includes the answers and explanations. */
  public record StoredQuiz(UUID id, UUID subjectId, UUID userId, String topic, UUID topicId, String questionsJson) {}

  private final JdbcTemplate jdbc;

  public QuizRepository(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public UUID create(UUID subjectId, UUID userId, String topic, UUID topicId, String questionsJson) {
    return jdbc.queryForObject("""
        insert into practice_quizzes (subject_id, user_id, topic, topic_id, questions_json)
        values (?, ?, ?, ?, ?::jsonb)
        returning id
        """, UUID.class, subjectId, userId, topic, topicId, questionsJson);
  }

  public Optional<StoredQuiz> find(UUID quizId) {
    return jdbc.query("""
        select id, subject_id, user_id, topic, topic_id, questions_json::text as questions_json
        from practice_quizzes where id = ?
        """, (rs, n) -> new StoredQuiz(
            rs.getObject("id", UUID.class),
            rs.getObject("subject_id", UUID.class),
            rs.getObject("user_id", UUID.class),
            rs.getString("topic"),
            rs.getObject("topic_id", UUID.class),
            rs.getString("questions_json")), quizId).stream().findFirst();
  }

  public boolean hasAttempt(UUID quizId) {
    Boolean exists = jdbc.queryForObject("select exists (select 1 from quiz_attempts where quiz_id = ?)", Boolean.class, quizId);
    return Boolean.TRUE.equals(exists);
  }

  public void saveAttempt(UUID quizId, UUID userId, String answersJson, int score, int total) {
    jdbc.update("""
        insert into quiz_attempts (quiz_id, user_id, answers_json, score, total)
        values (?, ?, ?::jsonb, ?, ?)
        """, quizId, userId, answersJson, score, total);
  }

  /** Whether a canonical syllabus topic belongs to the subject. */
  public boolean topicInSubject(UUID topicId, UUID subjectId) {
    Boolean exists = jdbc.queryForObject("select exists (select 1 from syllabus_topics where id = ? and subject_id = ?)",
        Boolean.class, topicId, subjectId);
    return Boolean.TRUE.equals(exists);
  }

  /** A student's understanding check-ins for a subject, as scores 1 (lost) to 5 (mastered). */
  public java.util.List<com.quickquery.portal.service.QuizAdvisor.Checkin> checkins(UUID subjectId, UUID userId) {
    return jdbc.query("""
        select topic, topic_id, created_at,
               case level when 'lost' then 1 when 'basic' then 2 when 'okay' then 3 when 'confident' then 4 else 5 end as score
        from understanding_entries where subject_id = ? and student_id = ?
        """, (rs, n) -> new com.quickquery.portal.service.QuizAdvisor.Checkin(
            rs.getString("topic"), rs.getObject("topic_id", UUID.class), rs.getInt("score"),
            rs.getTimestamp("created_at").toInstant()), subjectId, userId);
  }

  /** Questions and chosen answers from the student's most recent graded quizzes on a topic. */
  public record PastAttempt(String questionsJson, String answersJson) {}

  public java.util.List<PastAttempt> recentAttempts(UUID subjectId, UUID userId, String topic, int limit) {
    return jdbc.query("""
        select q.questions_json::text as questions_json, a.answers_json::text as answers_json
        from quiz_attempts a join practice_quizzes q on q.id = a.quiz_id
        where q.subject_id = ? and a.user_id = ? and lower(q.topic) = lower(?)
        order by a.created_at desc limit ?
        """, (rs, n) -> new PastAttempt(rs.getString("questions_json"), rs.getString("answers_json")),
        subjectId, userId, topic, limit);
  }
}
