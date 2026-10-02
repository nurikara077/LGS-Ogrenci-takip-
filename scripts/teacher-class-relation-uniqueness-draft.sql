-- Task 1C operational record. STATUS: the index below was ALREADY CREATED in
-- production and verified via pg_indexes as
-- teacher_class_relations_active_unique_idx. Do NOT run Phase 3 again: re-running
-- it returns 42P07 (relation already exists), which is harmless but unnecessary.
-- One pre-existing duplicate active row was soft-deactivated (is_active=false,
-- history preserved) before the index was created.
-- This repository has no versioned Supabase migrations directory; this file is
-- the repository record and contains no executable production writes.
-- The live schema snapshot (api/_lib/fixtures/teacherClassProductionSchema.json)
-- is a PostgREST OpenAPI capture (PK/FK/NOT NULL/default only) and does not list
-- indexes; use the Phase 0 query to verify the index.

-- Phase 0: read-only check of the indexes on the table. Expect
-- teacher_class_relations_active_unique_idx to be listed.
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'teacher_class_relations';

-- Phase 1a: read-only duplicate ACTIVE detection. These groups are exactly the
-- rows that make CREATE UNIQUE INDEX fail. Inactive history never blocks it.
SELECT
  organization_id,
  teacher_id,
  class_id,
  subject_id,
  COUNT(*) AS total_rows,
  COUNT(*) FILTER (WHERE is_active IS TRUE) AS active_rows,
  ARRAY_AGG(id ORDER BY created_at, id) FILTER (WHERE is_active IS TRUE) AS active_relation_ids
FROM public.teacher_class_relations
GROUP BY organization_id, teacher_id, class_id, subject_id
HAVING COUNT(*) FILTER (WHERE is_active IS TRUE) > 1
ORDER BY organization_id, teacher_id, class_id, subject_id;

-- Phase 1b: read-only. subject_id is nullable in production, and a unique index
-- treats NULLs as distinct, so these rows would NOT be protected by the index.
SELECT id, organization_id, teacher_id, class_id, is_active
FROM public.teacher_class_relations
WHERE subject_id IS NULL
ORDER BY organization_id, teacher_id, class_id;

-- Phase 2 (done before index creation): manual resolution, not included as executable SQL. Preserve all
-- history; for each duplicate group, verify ownership and assignment intent,
-- then soft-deactivate only extra active rows after explicit approval (keep the
-- oldest active row by created_at, id unless the owner decides otherwise). Never
-- hard-delete relation rows as part of this cleanup. Take a backup/export of the
-- affected rows first and re-run Phase 1a until it returns zero rows.

-- Phase 3 (ALREADY APPLIED IN PRODUCTION; kept for the record, do not re-run).
-- Partial unique index on active assignments only. It prevents concurrent
-- duplicates while allowing inactive history and safe reactivation of a prior
-- relation. CREATE INDEX CONCURRENTLY must run outside a transaction. If it
-- ever has to be recreated (e.g. after a failed attempt left an INVALID index),
-- drop the invalid index with DROP INDEX CONCURRENTLY first.
--
-- CREATE UNIQUE INDEX CONCURRENTLY teacher_class_relations_active_unique_idx
--   ON public.teacher_class_relations
--   (organization_id, teacher_id, class_id, subject_id)
--   WHERE is_active IS TRUE;

-- Phase 4: read-only verification that the index is valid and unique.
-- SELECT indexrelid::regclass, indisvalid, indisunique FROM pg_index
-- WHERE indexrelid = 'public.teacher_class_relations_active_unique_idx'::regclass;