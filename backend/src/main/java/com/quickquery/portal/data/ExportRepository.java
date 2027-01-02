package com.quickquery.portal.data;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Read-only queries behind the teacher CSV exports. Every query is scoped to one subject. */
@Repository
public class ExportRepository {
  private final JdbcTemplate jdbc;

  public ExportRepository(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public static final List<String> QUIZ_HEADER =
      List.of("Student", "Email", "Topic", "Score", "Out of", "Percent", "Taken at");

  /** One row per graded practice-quiz attempt. */
  public List<List<Object>> quizResults(UUID subjectId) {
    return jdbc.query("""
        select u.name, u.email, q.topic, a.score, a.total, a.created_at
        from quiz_attempts a
        join practice_quizzes q on q.id = a.quiz_id
        join app_users u on u.id = a.user_id
        where q.subject_id = ?
        order by a.created_at desc
        """, (rs, n) -> {
          int score = rs.getInt("score");
          int total = rs.getInt("total");
          List<Object> row = new ArrayList<>();
          row.add(rs.getString("name"));
          row.add(rs.getString("email"));
          row.add(rs.getString("topic"));
          row.add(score);
          row.add(total);
          row.add(total == 0 ? "" : Math.round(100.0 * score / total) + "%");
          row.add(iso(rs.getTimestamp("created_at")));
          return row;
        }, subjectId);
  }

  public static final List<String> UNDERSTANDING_HEADER =
      List.of("Student", "Email", "Topic", "Level", "Score (1-5)", "Note", "Rated at");

  /** One row per understanding check-in. */
  public List<List<Object>> understanding(UUID subjectId) {
    return jdbc.query("""
        select u.name, u.email, e.topic, e.level, e.note, e.created_at,
               case e.level when 'lost' then 1 when 'basic' then 2 when 'okay' then 3 when 'confident' then 4 else 5 end as score
        from understanding_entries e
        join app_users u on u.id = e.student_id
        where e.subject_id = ?
        order by e.created_at desc
        """, (rs, n) -> {
          List<Object> row = new ArrayList<>();
          row.add(rs.getString("name"));
          row.add(rs.getString("email"));
          row.add(rs.getString("topic"));
          row.add(rs.getString("level"));
          row.add(rs.getInt("score"));
          row.add(rs.getString("note"));
          row.add(iso(rs.getTimestamp("created_at")));
          return row;
        }, subjectId);
  }

  private static String iso(Timestamp t) {
    return t == null ? "" : t.toInstant().toString();
  }
}
