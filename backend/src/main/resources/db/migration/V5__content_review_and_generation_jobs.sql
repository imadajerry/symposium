-- ============================================================
-- V5: teacher review state machine + durable generation job queue.
--
-- generated_content: ready_for_review -> approved | rejected
--   (a teacher may also move approved/rejected content back to review).
-- generation_jobs: queued -> running -> done | failed, with retries.
--   Jobs live in Postgres, so they survive a restart of the web service.
-- ============================================================

ALTER TABLE generated_content DROP CONSTRAINT IF EXISTS generated_content_status_check;
ALTER TABLE generated_content ADD CONSTRAINT generated_content_status_check
  CHECK (status IN ('processing', 'ready_for_review', 'approved', 'rejected', 'failed'));

CREATE TABLE generation_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  syllabus_id UUID NOT NULL REFERENCES syllabi(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 3,
  last_error TEXT,
  run_after TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_generation_jobs_pick ON generation_jobs(status, run_after);
CREATE INDEX idx_generation_jobs_syllabus ON generation_jobs(syllabus_id);
