-- Verify the two existing session paths and the scoped homework/assessment APIs.
DO $$
DECLARE
  signature text;
  fn regprocedure;
BEGIN
  FOREACH signature IN ARRAY ARRAY[
    'public.education_portal_session_verify(text,uuid)',
    'public.education_portal_session_issue(text,text,uuid,timestamptz)',
    'public.education_portal_session_revoke(text,uuid)',
    'public.education_portal_session_change_password(text,uuid,text,text)',
    'public.education_assessment_rpc(text,text,public.education_level,text,jsonb)',
    'public.test_homework_closed_topics(text,text,text)',
    'public.test_homework_create(text,text,text,jsonb)',
    'public.test_homework_submit(text,text,text,jsonb)',
    'public.test_homework_approval(text,text,text,boolean,text)',
    'public.test_homework_details(text,text[])'
  ] LOOP
    fn := to_regprocedure(signature);
    IF fn IS NULL THEN RAISE EXCEPTION 'MISSING_RPC %', signature; END IF;
    IF has_function_privilege('anon',fn,'EXECUTE')
      OR has_function_privilege('authenticated',fn,'EXECUTE')
      OR NOT has_function_privilege('service_role',fn,'EXECUTE') THEN
      RAISE EXCEPTION 'CHECK_RPC_ACCESS %', signature;
    END IF;
  END LOOP;
END $$;
