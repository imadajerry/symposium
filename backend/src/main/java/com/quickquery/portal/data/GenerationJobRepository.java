package com.quickquery.portal.data;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Durable queue of syllabus generation jobs (table {@code generation_jobs}, see V5 migration). */
@Repository
public class GenerationJobRepository {
  public record Job(UUID id, UUID subjectId, UUID syllabusId, String status, int attempts, int maxAttempts,
      String lastError, Instant runAfter, Instant createdAt, Instant updatedAt) {}

  private static final String COLUMNS =
      "id, subject_id, syllabus_id, status, attempts, max_attempts, last_error, run_after, created_at, updated_at";

  private final JdbcTemplate jdbc;

  public GenerationJobRepository(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  /** Queue a job, replacing any not-yet-finished job for the same syllabus. */
  public Job enqueue(UUID subjectId, UUID syllabusId, int maxAttempts) {
    jdbc.update("delete from generation_jobs where syllabus_id = ? and status = 'queued'", syllabusId);
    return jdbc.queryForObject(
        "insert into generation_jobs (subject_id, syllabus_id, max_attempts) values (?, ?, ?) returning " + COLUMNS,
        this::map, subjectId, syllabusId, maxAttempts);
  }

  /** Atomically claim the oldest due job. Safe if several instances poll at once. */
  public Optional<Job> claimNext() {
    List<Job> claimed = jdbc.query("""
        update generation_jobs set status = 'running', attempts = attempts + 1, started_at = now(), updated_at = now()
        where id = (
          select id from generation_jobs
          where status = 'queued' and run_after <= now()
          order by run_after, created_at
          limit 1
          for update skip locked
        )
        returning\s""" + COLUMNS, this::map);
    return claimed.stream().findFirst();
  }

  public void markDone(UUID jobId) {
    jdbc.update("update generation_jobs set status = 'done', last_error = null, updated_at = now() where id = ?", jobId);
  }

  public void markFailed(UUID jobId, String error) {
    jdbc.update("update generation_jobs set status = 'failed', last_error = ?, updated_at = now() where id = ?", error, jobId);
  }

  /** Put a job back in the queue to run again after {@code delaySeconds}. */
  public void requeue(UUID jobId, String error, long delaySeconds) {
    jdbc.update("""
        update generation_jobs set status = 'queued', last_error = ?, run_after = now() + make_interval(secs => ?), updated_at = now()
        where id = ?""", error, (double) delaySeconds, jobId);
  }

  /** Jobs left 'running' by a crashed or restarted instance go back to the queue. */
  public int requeueStale(long olderThanSeconds) {
    return jdbc.update("""
        update generation_jobs set status = 'queued', last_error = 'Interrupted by a restart', updated_at = now()
        where status = 'running' and started_at < now() - make_interval(secs => ?)""", (double) olderThanSeconds);
  }

  public List<Job> listForSubject(UUID subjectId) {
    return jdbc.query("select " + COLUMNS + " from generation_jobs where subject_id = ? order by created_at desc limit 50",
        this::map, subjectId);
  }

  private Job map(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
    return new Job(rs.getObject("id", UUID.class), rs.getObject("subject_id", UUID.class), rs.getObject("syllabus_id", UUID.class),
        rs.getString("status"), rs.getInt("attempts"), rs.getInt("max_attempts"), rs.getString("last_error"),
        rs.getTimestamp("run_after").toInstant(), rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant());
  }
}
