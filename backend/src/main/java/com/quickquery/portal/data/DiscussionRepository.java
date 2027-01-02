package com.quickquery.portal.data;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Storage for the per-subject discussion hub: posts, replies, helpful votes, reports and "new" markers. */
@Repository
public class DiscussionRepository {

  public record ReplyView(UUID id, UUID userId, String authorName, String authorRole, String content,
      Instant createdAt, int helpful, boolean iFoundHelpful, boolean isNew, int reports) {}

  public record PostView(UUID id, UUID userId, String authorName, String authorRole, String content,
      UUID topicId, String topicName, Instant createdAt, int helpful, boolean iFoundHelpful,
      UUID acceptedReplyId, boolean isNew, int reports, List<ReplyView> replies) {}

  private final JdbcTemplate jdbc;

  public DiscussionRepository(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  /** All posts of a subject, newest activity first, with replies oldest first. Report counts are only filled for moderators. */
  public List<PostView> list(UUID subjectId, UUID viewerId, boolean moderator) {
    Instant seen = jdbc.query("select seen_at from discussion_seen where user_id = ? and subject_id = ?",
        (rs, i) -> rs.getObject(1, OffsetDateTime.class).toInstant(), viewerId, subjectId)
        .stream().findFirst().orElse(null);

    List<ReplyRow> replyRows = jdbc.query("""
        select r.id, r.question_id, r.user_id, u.name, u.role, r.content, r.created_at,
               (select count(*) from discussion_votes v where v.target_type = 'reply' and v.target_id = r.id) as helpful,
               exists (select 1 from discussion_votes v where v.target_type = 'reply' and v.target_id = r.id and v.user_id = ?) as mine,
               (select count(*) from discussion_reports x where x.target_type = 'reply' and x.target_id = r.id) as reports
        from replies r
        join questions q on q.id = r.question_id
        join app_users u on u.id = r.user_id
        where q.subject_id = ?
        order by r.created_at asc
        """, (rs, i) -> {
          Instant created = rs.getObject("created_at", OffsetDateTime.class).toInstant();
          UUID author = rs.getObject("user_id", UUID.class);
          return new ReplyRow(rs.getObject("question_id", UUID.class), new ReplyView(
              rs.getObject("id", UUID.class), author, rs.getString("name"), rs.getString("role"), rs.getString("content"),
              created, rs.getInt("helpful"), rs.getBoolean("mine"), isNew(seen, created, author, viewerId),
              moderator ? rs.getInt("reports") : 0));
        }, viewerId, subjectId);

    List<PostView> posts = new ArrayList<>(jdbc.query("""
        select q.id, q.user_id, u.name, u.role, q.content, q.topic_id, t.topic_name, q.created_at, q.accepted_reply_id,
               (select count(*) from discussion_votes v where v.target_type = 'question' and v.target_id = q.id) as helpful,
               exists (select 1 from discussion_votes v where v.target_type = 'question' and v.target_id = q.id and v.user_id = ?) as mine,
               (select count(*) from discussion_reports x where x.target_type = 'question' and x.target_id = q.id) as reports
        from questions q
        join app_users u on u.id = q.user_id
        left join syllabus_topics t on t.id = q.topic_id
        where q.subject_id = ?
        """, (rs, i) -> {
          UUID id = rs.getObject("id", UUID.class);
          Instant created = rs.getObject("created_at", OffsetDateTime.class).toInstant();
          UUID author = rs.getObject("user_id", UUID.class);
          List<ReplyView> replies = replyRows.stream().filter(r -> r.questionId().equals(id)).map(ReplyRow::reply).toList();
          return new PostView(id, author, rs.getString("name"), rs.getString("role"), rs.getString("content"),
              rs.getObject("topic_id", UUID.class), rs.getString("topic_name"), created, rs.getInt("helpful"), rs.getBoolean("mine"),
              rs.getObject("accepted_reply_id", UUID.class), isNew(seen, created, author, viewerId),
              moderator ? rs.getInt("reports") : 0, replies);
        }, viewerId, subjectId));

    posts.sort((a, b) -> lastActivity(b).compareTo(lastActivity(a)));
    return posts;
  }

  private record ReplyRow(UUID questionId, ReplyView reply) {}

  private static Instant lastActivity(PostView p) {
    Instant latest = p.createdAt();
    for (ReplyView r : p.replies()) {
      if (r.createdAt().isAfter(latest)) latest = r.createdAt();
    }
    return latest;
  }

  /** Something is new when someone else wrote it after the viewer last opened this subject's Discuss page. */
  private static boolean isNew(Instant seen, Instant created, UUID author, UUID viewer) {
    return !author.equals(viewer) && (seen == null || created.isAfter(seen));
  }

  /** How many posts have new posts or replies from others since the viewer last looked. */
  public int countWithNews(UUID subjectId, UUID viewerId) {
    Integer n = jdbc.queryForObject("""
        select count(*) from questions q
        where q.subject_id = ?
          and (
            (q.user_id <> ? and q.created_at > coalesce((select seen_at from discussion_seen where user_id = ? and subject_id = ?), '-infinity'))
            or exists (select 1 from replies r where r.question_id = q.id and r.user_id <> ?
                and r.created_at > coalesce((select seen_at from discussion_seen where user_id = ? and subject_id = ?), '-infinity'))
          )
        """, Integer.class, subjectId, viewerId, viewerId, subjectId, viewerId, viewerId, subjectId);
    return n == null ? 0 : n;
  }

  public void markSeen(UUID subjectId, UUID userId) {
    jdbc.update("""
        insert into discussion_seen (user_id, subject_id, seen_at) values (?, ?, now())
        on conflict (user_id, subject_id) do update set seen_at = now()
        """, userId, subjectId);
  }

  public UUID createPost(UUID subjectId, UUID userId, String content, UUID topicId) {
    return jdbc.queryForObject("""
        insert into questions (subject_id, user_id, content, topic_id)
        values (?, ?, ?, (select id from syllabus_topics where id = ? and subject_id = ?))
        returning id
        """, UUID.class, subjectId, userId, content, topicId, subjectId);
  }

  public UUID createReply(UUID postId, UUID userId, String content) {
    UUID id = jdbc.queryForObject("""
        insert into replies (question_id, user_id, content) values (?, ?, ?) returning id
        """, UUID.class, postId, userId, content);
    jdbc.update("update questions set is_answered = true where id = ?", postId);
    return id;
  }

  public Optional<UUID> postSubject(UUID postId) {
    return one("select subject_id from questions where id = ?", postId);
  }

  public Optional<UUID> postAuthor(UUID postId) {
    return one("select user_id from questions where id = ?", postId);
  }

  public Optional<UUID> replyAuthor(UUID replyId) {
    return one("select user_id from replies where id = ?", replyId);
  }

  public Optional<UUID> replyPost(UUID replyId) {
    return one("select question_id from replies where id = ?", replyId);
  }

  private Optional<UUID> one(String sql, UUID arg) {
    try {
      return Optional.ofNullable(jdbc.queryForObject(sql, UUID.class, arg));
    } catch (EmptyResultDataAccessException e) {
      return Optional.empty();
    }
  }

  /** Adds or removes the user's "helpful" vote and returns the new state. */
  public boolean toggleVote(String type, UUID targetId, UUID userId) {
    int removed = jdbc.update("delete from discussion_votes where user_id = ? and target_type = ? and target_id = ?", userId, type, targetId);
    boolean on = removed == 0;
    if (on) {
      jdbc.update("insert into discussion_votes (user_id, target_type, target_id) values (?, ?, ?)", userId, type, targetId);
    }
    if ("question".equals(type)) {
      jdbc.update("update questions set upvotes = (select count(*) from discussion_votes where target_type = 'question' and target_id = ?) where id = ?", targetId, targetId);
    }
    return on;
  }

  public void report(String type, UUID targetId, UUID userId) {
    jdbc.update("""
        insert into discussion_reports (user_id, target_type, target_id) values (?, ?, ?)
        on conflict do nothing
        """, userId, type, targetId);
  }

  public void dismissReports(String type, UUID targetId) {
    jdbc.update("delete from discussion_reports where target_type = ? and target_id = ?", type, targetId);
  }

  /** Marks a reply as the best answer; pass null to clear it. */
  public void accept(UUID postId, UUID replyId) {
    jdbc.update("update questions set accepted_reply_id = ? where id = ?", replyId, postId);
  }

  public void deletePost(UUID postId) {
    jdbc.update("delete from discussion_votes where target_type = 'reply' and target_id in (select id from replies where question_id = ?)", postId);
    jdbc.update("delete from discussion_reports where target_type = 'reply' and target_id in (select id from replies where question_id = ?)", postId);
    jdbc.update("delete from discussion_votes where target_type = 'question' and target_id = ?", postId);
    jdbc.update("delete from discussion_reports where target_type = 'question' and target_id = ?", postId);
    jdbc.update("delete from questions where id = ?", postId);
  }

  public void deleteReply(UUID replyId, UUID postId) {
    jdbc.update("delete from discussion_votes where target_type = 'reply' and target_id = ?", replyId);
    jdbc.update("delete from discussion_reports where target_type = 'reply' and target_id = ?", replyId);
    jdbc.update("delete from replies where id = ?", replyId);
    jdbc.update("update questions set is_answered = exists (select 1 from replies where question_id = ?) where id = ?", postId, postId);
  }
}
