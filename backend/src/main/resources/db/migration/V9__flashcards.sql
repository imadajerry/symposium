-- ============================================================
-- V9: AI flashcards with spaced review. A student makes a deck (a short
-- summary plus cards) from a topic or pasted notes; each card is scheduled
-- for review with a simple SM-2 style interval.
-- ============================================================

CREATE TABLE flashcard_decks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  title VARCHAR(300) NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  source VARCHAR(20) NOT NULL DEFAULT 'topic' CHECK (source IN ('topic', 'notes')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE flashcards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id UUID NOT NULL REFERENCES flashcard_decks(id) ON DELETE CASCADE,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  ease NUMERIC(4,2) NOT NULL DEFAULT 2.5,
  interval_days INT NOT NULL DEFAULT 0,
  repetitions INT NOT NULL DEFAULT 0,
  lapses INT NOT NULL DEFAULT 0,
  due_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_flashcard_decks_subject_user ON flashcard_decks(subject_id, user_id);
CREATE INDEX idx_flashcards_deck_due ON flashcards(deck_id, due_at);
