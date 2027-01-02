-- ============================================================
-- V7: Study library. Materials get a type (notes / study material /
-- past paper), an optional exam year and topic, and full-text search.
-- File bytes are kept in Postgres so they survive redeploys on hosts
-- with an ephemeral disk (files from before this migration stay on disk).
-- ============================================================

ALTER TABLE course_materials
  ADD COLUMN kind VARCHAR(20) NOT NULL DEFAULT 'study_material'
    CHECK (kind IN ('notes', 'study_material', 'past_paper')),
  ADD COLUMN exam_year SMALLINT,
  ADD COLUMN topic VARCHAR(200),
  ADD COLUMN size_bytes BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN search_tsv tsvector GENERATED ALWAYS AS (
    to_tsvector('english'::regconfig,
      coalesce(title, '') || ' ' || coalesce(topic, '') || ' ' || left(coalesce(extracted_text, ''), 100000))
  ) STORED;

CREATE INDEX course_materials_subject_idx ON course_materials (subject_id, created_at DESC);
CREATE INDEX course_materials_search_idx ON course_materials USING GIN (search_tsv);

CREATE TABLE material_files (
  material_id UUID PRIMARY KEY REFERENCES course_materials(id) ON DELETE CASCADE,
  data BYTEA NOT NULL
);
