-- 134-A: count each published book test once, including independent attempts.
-- Preserve the deployed reader's access checks, privileges and page calculations.
DO $migration$
DECLARE
  reader regprocedure := 'education_private.teacher_resource_preview(text,text,public.education_level,text)'::regprocedure;
  definition text := replace(pg_get_functiondef(reader), E'\r', '');
  previous text := $old$(SELECT count(DISTINCT x.resource_test_id) FROM public.student_test_progress p
         JOIN public.task_tests x ON x.id=p.task_test_id AND x.organization_id=o AND x.education_level=l AND x.student_id=s.student_id AND x.task_id=p.task_id AND x.inactive_at IS NULL
         JOIN tests rt ON rt.id=x.resource_test_id
         JOIN public.study_records r ON r.id=p.study_record_id AND r.organization_id=o AND r.education_level=l AND r.student_id=s.student_id AND r.task_id=p.task_id AND r.resource_id=book.id AND NOT r.is_deleted
         WHERE p.organization_id=o AND p.education_level=l AND p.student_id=s.student_id AND p.withdrawn_at IS NULL)$old$;
  revised text := $new$(SELECT count(*) FROM (
         SELECT x.resource_test_id FROM public.student_test_progress p
         JOIN public.task_tests x ON x.id=p.task_test_id AND x.organization_id=o AND x.education_level=l AND x.student_id=s.student_id AND x.task_id=p.task_id AND x.inactive_at IS NULL
         JOIN tests rt ON rt.id=x.resource_test_id
         JOIN public.study_records r ON r.id=p.study_record_id AND r.organization_id=o AND r.education_level=l AND r.student_id=s.student_id AND r.task_id=p.task_id AND r.resource_id=book.id AND NOT r.is_deleted
         WHERE p.organization_id=o AND p.education_level=l AND p.student_id=s.student_id AND p.withdrawn_at IS NULL
         UNION
         SELECT ca.test_id FROM education_private.catalogue_attempts ca
         JOIN tests rt ON rt.id=ca.test_id AND rt.revision=ca.revision
         WHERE ca.organization_id=o AND ca.education_level=l AND ca.student_id=s.student_id
       ) AS solved)$new$;
BEGIN
  IF to_regclass('education_private.catalogue_attempts') IS NULL
     OR cardinality(string_to_array(definition, previous)) IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION '134-A: missing catalogue or unexpected teacher preview definition';
  END IF;
  EXECUTE replace(definition, previous, revised);
END
$migration$;
