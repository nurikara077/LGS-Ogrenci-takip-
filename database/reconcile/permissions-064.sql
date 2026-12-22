-- 064: isolated rehearsal body only. Executed inside check-064.mjs, never auto-applied.
SET LOCAL lock_timeout = '3s';

-- Fail before granting access to a changed security-definer function.
DO $guard$
BEGIN
  IF EXISTS (
    SELECT FROM (VALUES
      ('teacher_homework_preview(text,text,public.education_level)', '5bbbdcac85c9183ff2cfcad52843eee9'),
      ('teacher_homework_create(text,text,public.education_level,jsonb)', '278f78e693e1bb98fb92584163b58f4e'),
      ('teacher_homework_approval(text,text,public.education_level,text,text,boolean)', 'c1e847374973b310f29002e7654b880c')
    ) AS expected(signature,revision)
    WHERE NOT EXISTS (
      SELECT FROM pg_catalog.pg_proc p
      WHERE p.oid=to_regprocedure('education_private.'||expected.signature)
        AND p.prosecdef AND p.proconfig @> ARRAY['search_path=""']
        AND p.proowner=to_regrole('postgres')
        AND md5(replace(p.prosrc,chr(13),''))=expected.revision
        AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
        AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
    )
  ) THEN RAISE EXCEPTION '064 unexpected homework function or permission'; END IF;
END $guard$;

GRANT EXECUTE ON FUNCTION
  education_private.teacher_homework_preview(text,text,public.education_level),
  education_private.teacher_homework_create(text,text,public.education_level,jsonb),
  education_private.teacher_homework_approval(text,text,public.education_level,text,text,boolean)
TO service_role;

REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLE
  public.auth_credentials, public.class_resource_assignments, public.classes,
  public.completed_pages, public.notifications, public.organizations, public.resource_topics,
  public.resources, public.student_resource_assignments, public.students, public.study_records,
  public.subjects, public.tasks, public.teacher_class_relations, public.teacher_resource_assignments,
  public.teacher_student_relations, public.teachers, public.users, public.weekly_plans
FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

ALTER FUNCTION public.create_exam_result_import(uuid,text,text,date,text,text,text,jsonb) SET search_path = '';
ALTER FUNCTION public.create_exam_result_import_once(text,timestamptz,uuid,text,text,date,text,text,text,jsonb) SET search_path = '';
ALTER FUNCTION public.set_updated_at() SET search_path = '';
ALTER FUNCTION public.approve_exam_result_import_row(uuid,text,text) SET search_path = '';
ALTER FUNCTION public.update_exam_result_import_metadata(uuid,text,text,text,date) SET search_path = '';

-- Existing server functions run as table owner. No new client policy or FORCE RLS.
ALTER TABLE education_private.catalogue_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE education_private.reported_exam_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE education_private.resource_editions ENABLE ROW LEVEL SECURITY;
