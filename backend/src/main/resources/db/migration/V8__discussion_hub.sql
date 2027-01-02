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
