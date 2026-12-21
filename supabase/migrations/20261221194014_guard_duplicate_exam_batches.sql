-- 043. No backfill. The existing deferred common_exam_seal updates the new
-- import after all its rows are available. The existing unique index covers
-- concurrent sealed imports, this guard covers older unsealed imports.
SET LOCAL lock_timeout = '3s';

CREATE FUNCTION education_private.check_legacy_exam_content()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.exam_result_imports i
    JOIN public.exam_result_import_rows r
      ON r.import_id=i.id AND r.organization_id=i.organization_id
      AND r.education_level=i.education_level
    WHERE i.organization_id=NEW.organization_id AND i.education_level=NEW.education_level
      AND i.id<>NEW.id AND i.content_fingerprint IS NULL
    GROUP BY i.id
    HAVING public.exam_result_content_fingerprint(jsonb_agg(jsonb_build_object(
      'student_number',r.student_number,'student_label',r.student_label,
      'subject_scores',r.subject_scores) ORDER BY r.row_number))=NEW.content_fingerprint
  ) THEN
    RAISE EXCEPTION 'Duplicate historical exam import' USING ERRCODE='23505';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION education_private.check_legacy_exam_content() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER check_legacy_exam_content BEFORE UPDATE OF content_fingerprint ON public.exam_result_imports
  FOR EACH ROW WHEN (OLD.content_fingerprint IS NULL AND NEW.content_fingerprint IS NOT NULL)
  EXECUTE FUNCTION education_private.check_legacy_exam_content();

-- Keep request idempotency distinct from semantic identity. The receipt is
-- inserted last, in the same transaction as the entire validated YKS batch.
ALTER TABLE education_private.yks_import_receipts ADD COLUMN batch_digest bytea;
CREATE UNIQUE INDEX yks_batch_once ON education_private.yks_import_receipts(organization_id,batch_digest)
  WHERE batch_digest IS NOT NULL;

CREATE FUNCTION education_private.yks_batch_digest(org text, req uuid)
RETURNS bytea LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT sha256(convert_to(jsonb_agg(jsonb_build_array(
    r.exam_type,r.exam_date,r.student_id,
    (SELECT jsonb_agg(jsonb_build_array(s->>'section',(s->>'correct')::int,(s->>'incorrect')::int)
                      ORDER BY s->>'section')
     FROM jsonb_array_elements(r.scores) s)
  ) ORDER BY r.student_id)::text,'UTF8'))
  FROM education_private.yks_exam_results r
  WHERE r.organization_id=org AND r.request_key=req
$$;
REVOKE ALL ON FUNCTION education_private.yks_batch_digest(text,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION education_private.check_yks_batch()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  NEW.batch_digest:=education_private.yks_batch_digest(NEW.organization_id,NEW.request_key);
  IF NEW.batch_digest IS NULL THEN
    RAISE EXCEPTION 'Missing YKS rows' USING ERRCODE='22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM education_private.yks_import_receipts old_batch
    WHERE old_batch.organization_id=NEW.organization_id AND old_batch.batch_digest IS NULL
      AND old_batch.saved_count=NEW.saved_count
      AND education_private.yks_batch_digest(old_batch.organization_id,old_batch.request_key)=NEW.batch_digest
  ) THEN
    RAISE EXCEPTION 'Duplicate historical YKS batch' USING ERRCODE='23505';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION education_private.check_yks_batch() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER check_yks_batch BEFORE INSERT ON education_private.yks_import_receipts
  FOR EACH ROW EXECUTE FUNCTION education_private.check_yks_batch();
