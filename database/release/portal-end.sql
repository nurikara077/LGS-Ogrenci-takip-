-- Scope the isolated assessment adapter to its caller's organization and level.
DO $runtime$
DECLARE t text; pred text; f record;
BEGIN
 FOREACH t IN ARRAY ARRAY['users','classes','subjects','students','teachers','teacher_class_relations',
  'teacher_student_relations','student_class_memberships','resources','resource_topics','resource_units',
  'resource_tests','class_resource_assignments','teacher_resource_assignments','student_resource_assignments',
  'class_task_assignment_batches','class_task_assignment_requests','homework_write_requests','tasks',
  'task_tests','legacy_task_test_conversions','student_test_progress','study_records','completed_pages'] LOOP
   IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=format('public.%I',t)::regclass)
   THEN RAISE EXCEPTION 'Missing row security %',t; END IF;
   pred:='organization_id=education_private.request_claim(''lgs_organization_id'')';
   IF t<>'users' THEN pred:=pred||' AND education_level=education_private.assessment_write_level()'; END IF;
   EXECUTE format('GRANT SELECT ON public.%I TO lgs_education_runtime',t);
   EXECUTE format('CREATE POLICY portal_scope ON public.%I AS RESTRICTIVE TO lgs_education_runtime USING (%s) WITH CHECK (%s)',t,pred,pred);
   EXECUTE format('CREATE POLICY portal_runtime ON public.%I TO lgs_education_runtime USING (%s) WITH CHECK (%s)',t,pred,pred);
   IF t IN ('tasks','task_tests','class_task_assignment_batches','class_task_assignment_requests',
            'homework_write_requests','student_test_progress','study_records','completed_pages') THEN
     EXECUTE format('ALTER TABLE public.%I ALTER education_level SET DEFAULT education_private.assessment_write_level()',t);
     EXECUTE format('GRANT INSERT,UPDATE ON public.%I TO lgs_education_runtime',t);
   END IF;
 END LOOP;
 FOR f IN SELECT oid::regprocedure sig,proname,pronamespace,prosecdef,proconfig
 FROM pg_proc WHERE pronamespace='education_private'::regnamespace OR
 (pronamespace='public'::regnamespace AND proname LIKE 'education\_%') LOOP
   EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC,anon,authenticated',f.sig);
   IF f.pronamespace='public'::regnamespace THEN
     IF NOT has_function_privilege('service_role',f.sig,'EXECUTE') THEN RAISE EXCEPTION 'Missing API grant %',f.sig; END IF;
   ELSIF f.proname LIKE 'test_homework_%' OR f.proname IN
     ('set_catalog_scope','has_education_access','request_claim','assessment_write_level') THEN
     EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO lgs_education_runtime',f.sig);
   END IF;
 END LOOP;
END $runtime$;
REVOKE ALL ON ALL TABLES IN SCHEMA education_private FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
REVOKE EXECUTE ON FUNCTION education_private.assessment_rpc(text,text,public.education_level,text,jsonb) FROM service_role;
GRANT EXECUTE ON FUNCTION education_private.assessment_write_level(),education_private.request_claim(text) TO service_role;
GRANT UPDATE(id) ON public.resources,public.resource_tests,public.resource_topics,public.students TO lgs_education_runtime;
GRANT SELECT(organization_id,task_id) ON public.class_task_prejoin_task_evaluations TO lgs_education_runtime;
-- 053: public wrappers use SECURITY INVOKER. Both calls must be accessible
-- to the server role without granting client roles direct execution.
DO $homework_access$
DECLARE signature text; fn regprocedure;
BEGIN
 IF NOT has_schema_privilege('service_role','public','USAGE')
    OR NOT has_schema_privilege('service_role','education_private','USAGE')
 THEN RAISE EXCEPTION 'Missing homework schema access'; END IF;
 FOREACH signature IN ARRAY ARRAY[
   'teacher_homework_preview(text,text,public.education_level)',
   'teacher_homework_create(text,text,public.education_level,jsonb)',
   'teacher_homework_approval(text,text,public.education_level,text,text,boolean)'
 ] LOOP
   FOREACH fn IN ARRAY ARRAY[
     ('public.education_'||signature)::regprocedure,
     ('education_private.'||signature)::regprocedure
   ] LOOP
     IF NOT has_function_privilege('service_role',fn,'EXECUTE')
        OR has_function_privilege('anon',fn,'EXECUTE')
        OR has_function_privilege('authenticated',fn,'EXECUTE')
     THEN RAISE EXCEPTION 'Unexpected homework permissions for %',fn; END IF;
   END LOOP;
 END LOOP;
END $homework_access$;

REVOKE lgs_education_runtime FROM CURRENT_USER;

-- Preserve current middle-school access only. Teacher rights come from assignments.
INSERT INTO public.user_education_level_access(organization_id,user_id,education_level)
 SELECT u.organization_id,u.id,'MIDDLE_SCHOOL' FROM public.users u
 WHERE u.is_active AND (u.role='ADMIN' OR (u.role='STUDENT' AND EXISTS (
 SELECT FROM public.students s WHERE s.organization_id=u.organization_id AND s.user_id=u.id
 AND s.education_level='MIDDLE_SCHOOL' AND s.is_active)))
 ON CONFLICT DO NOTHING;
NOTIFY pgrst,'reload schema';
-- Explicit, tenant-bound admin opt-in. No automatic high-school student access.
DO $admin$
DECLARE org text:=current_setting('lgs.portal_org',true);
 actor text:=current_setting('lgs.portal_admin',true);
BEGIN
 INSERT INTO public.user_education_level_access(organization_id,user_id,education_level)
 SELECT organization_id,id,'HIGH_SCHOOL' FROM public.users
 WHERE organization_id=org AND id=actor AND is_active AND role='ADMIN';
 IF NOT FOUND THEN RAISE EXCEPTION 'REVIEW_PORTAL_ADMIN'; END IF;
END $admin$;
