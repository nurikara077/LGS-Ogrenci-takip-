-- 043 staging rollback only. Preserve new digests in a backup before removal.
BEGIN;
SET LOCAL lock_timeout = '3s';
DROP TRIGGER check_yks_batch ON education_private.yks_import_receipts;
DROP FUNCTION education_private.check_yks_batch();
DROP FUNCTION education_private.yks_batch_digest(text,uuid);
DROP INDEX education_private.yks_batch_once;
ALTER TABLE education_private.yks_import_receipts DROP COLUMN batch_digest;
DROP TRIGGER check_legacy_exam_content ON public.exam_result_imports;
DROP FUNCTION education_private.check_legacy_exam_content();
COMMIT;
