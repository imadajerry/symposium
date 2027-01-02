-- V8: student discussion hub
-- Topic tags and a chosen best answer on posts, "helpful" votes, reports for
-- moderation, and a per-subject "last seen" marker so new activity can be shown.

ALTER TABLE questions
  ADD COLUMN topic_id UUID REFERENCES syllabus_topics(id) ON DELETE SET NULL,
  ADD COLUMN accepted_reply_id UUID REFERENCES replies(id) ON DELETE SET NULL;

CREATE INDEX idx_questions_topic ON questions(topic_id);

CREATE TABLE discussion_votes (
  user_id     UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  target_type VARCHAR(10) NOT NULL CHECK (target_type IN ('question', 'reply')),
  target_id   UUID NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, target_type, target_id)
);
CREATE INDEX idx_discussion_votes_target ON discussion_votes(target_type, target_id);

CREATE TABLE discussion_reports (
  user_id     UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  target_type VARCHAR(10) NOT NULL CHECK (target_type IN ('question', 'reply')),
  target_id   UUID NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, target_type, target_id)
);
CREATE INDEX idx_discussion_reports_target ON discussion_reports(target_type, target_id);

CREATE TABLE discussion_seen (
  user_id    UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  seen_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, subject_id)
);

-- Bring the old global "peer threads" into the feed. The originals are left
-- untouched. A peer thread was visible to every signed-in user and belonged to no
-- subject, so each one is copied into the earliest subject its author is in. That
-- only narrows who can see it (to people in that subject) and never widens it.
-- Threads whose author is in no subject, and replies whose sender was deleted,
-- are not copied.
CREATE TEMP TABLE _peer_map AS
SELECT c.id AS conversation_id,
       gen_random_uuid() AS question_id,
       c.owner_id,
       c.title,
       c.created_at,
       (SELECT e.subject_id FROM enrollments e
         WHERE e.user_id = c.owner_id
         ORDER BY e.created_at ASC, e.subject_id ASC LIMIT 1) AS subject_id
FROM conversations c
WHERE c.scope = 'peer_global';

DELETE FROM _peer_map WHERE subject_id IS NULL;

INSERT INTO questions (id, subject_id, user_id, content, is_answered, created_at)
SELECT m.question_id, m.subject_id, m.owner_id, m.title,
       EXISTS (SELECT 1 FROM messages x WHERE x.conversation_id = m.conversation_id AND x.sender_id IS NOT NULL AND x.sender_type = 'user'),
       m.created_at
FROM _peer_map m;

INSERT INTO replies (question_id, user_id, content, created_at)
SELECT m.question_id, x.sender_id, x.content, x.created_at
FROM _peer_map m
JOIN messages x ON x.conversation_id = m.conversation_id
WHERE x.sender_id IS NOT NULL AND x.sender_type = 'user'
ORDER BY x.created_at;

DROP TABLE _peer_map;
