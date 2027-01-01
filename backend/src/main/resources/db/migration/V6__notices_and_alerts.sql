-- ============================================================
-- V6: Class notices and deadlines, plus simple in-app alerts.
-- A teacher posts a notice (optionally with a due date) to a subject;
-- enrolled people get an alert. Students also get an alert when a
-- question they asked is answered.
-- ============================================================

CREATE TABLE notices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  body TEXT,
  due_at TIMESTAMPTZ,          -- null = a plain notice; set = a deadline
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  kind VARCHAR(30) NOT NULL,   -- 'notice' | 'deadline' | 'answer'
  message VARCHAR(300) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);

CREATE INDEX idx_notices_subject ON notices(subject_id, created_at DESC);
CREATE INDEX idx_alerts_user ON alerts(user_id, created_at DESC);
