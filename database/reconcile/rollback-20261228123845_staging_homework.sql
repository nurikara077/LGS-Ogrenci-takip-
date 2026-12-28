-- 146 / 20261228123845. Staging layout only, alternative to 20261228114602.
-- Restore direct dispatch without overwriting subsequent edits.
DO $stage146$
DECLARE
  saved_path text := current_setting('search_path');
  item record;
  api constant text := 'public.education_assessment_rpc';
  internal constant text := 'education_private.assessment_rpc';
  target regprocedure;
  src text;
  ddl text;
  acl aclitem[];
  args text;
  old_call text;
  new_call text;
BEGIN
  PERFORM set_config('search_path','pg_catalog,pg_temp',true);
  IF NOT pg_try_advisory_xact_lock(20261228114602) THEN RAISE EXCEPTION '146 busy'; END IF;
  IF current_user <> 'postgres' OR (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)
     OR NOT has_schema_privilege(current_user,'education_private','USAGE')
     OR NOT has_schema_privilege(current_user,'education_private','CREATE')
     OR NOT has_schema_privilege(current_user,'public','USAGE')
     OR NOT pg_has_role(current_user,'service_role','USAGE')
     OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='education_private'::regnamespace
                AND proname IN ('homework_146_create','homework_146_submit','homework_146_manage','homework_146_approval')) THEN
    RAISE EXCEPTION '146 incompatible executor or layout';
  END IF;

  -- The public entry is SECURITY INVOKER. Keep its privileges and the shared dispatcher intact.
  FOR item IN SELECT * FROM (VALUES
    (api,'postgres',false,'354f5ca7cf9e980aac528415c0eccb65d98fea4e6cea1fb04cf57e77e5d5239d'),
    (internal,'lgs_education_runtime',true,'72efa28c83ffb89a183fac70d346b89f2b6df4fdff436055c9d016e3f5f18e19')
  ) AS v(fn,owner_name,definer,digest) LOOP
    target := (item.fn||'(text,text,public.education_level,text,jsonb)')::regprocedure;
    IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace=n.oid
        WHERE n.nspname||'.'||p.proname=item.fn)<>1 OR NOT EXISTS (
      SELECT FROM pg_proc WHERE oid=target AND proowner=item.owner_name::regrole
        AND prosecdef=item.definer AND prorettype='jsonb'::regtype
        AND proconfig=CASE WHEN item.definer THEN ARRAY['search_path=""','row_security=on'] ELSE ARRAY['search_path=""'] END
        AND encode(sha256(convert_to(prosrc,'UTF8')),'hex')=item.digest
        AND has_function_privilege('postgres',oid,'EXECUTE')
        AND has_function_privilege('service_role',oid,'EXECUTE')
        AND NOT has_function_privilege('anon',oid,'EXECUTE')
        AND NOT has_function_privilege('authenticated',oid,'EXECUTE')
    ) THEN RAISE EXCEPTION '146 unexpected dispatcher %',target; END IF;
  END LOOP;

  FOR item IN SELECT * FROM (VALUES
    ('teacher_assignment_create','create','fb663e091a761a9462ddaf048dc0d77938615ef1ba23bc8f869567dc4c0dfb98'),
    ('student_portal_write','submit','a5479f8eb3e3286ad52f3a37c7bde1fbe136812603706b68f06088ede59e3509'),
    ('teacher_homework_manage','manage','d9754d183e7d047032a556f8665627593ca344d48043bed8bb093759cc61833a'),
    ('teacher_homework_approval','approval','97d34faad1df54e881ff1a0c117060a1f4c99996364770a32eabe7e76daf91ca')
  ) AS v(fn,action,digest) LOOP
    target := ('education_private.'||item.fn||CASE WHEN item.action='approval'
        THEN '(text,text,public.education_level,text,text,boolean)' ELSE '(text,text,public.education_level,jsonb)' END)::regprocedure;
    args := CASE WHEN item.action='approval' THEN '(p_org,p_actor,p_level,' ELSE '(o,a,l,' END
            ||quote_literal('test_homework_'||item.action)||',';
    old_call := api||args;
    new_call := internal||args;
    SELECT prosrc,pg_get_functiondef(oid),proacl INTO STRICT src,ddl,acl
      FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole AND prosecdef
      AND proconfig=ARRAY['search_path=""'] AND prorettype='jsonb'::regtype
      AND has_function_privilege('service_role',oid,'EXECUTE')
      AND NOT has_function_privilege('anon',oid,'EXECUTE')
      AND NOT has_function_privilege('authenticated',oid,'EXECUTE');
    IF cardinality(string_to_array(src,old_call))<>2
       OR encode(sha256(convert_to(replace(src,old_call,new_call),'UTF8')),'hex')<>item.digest THEN
      RAISE EXCEPTION '146 unexpected body for %',target;
    END IF;
    EXECUTE replace(ddl,old_call,new_call);
    IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole
      AND prosrc=replace(src,old_call,new_call) AND proacl IS NOT DISTINCT FROM acl
      AND prosecdef AND proconfig=ARRAY['search_path=""']) THEN
      RAISE EXCEPTION '146 unexpected change for %',target;
    END IF;
  END LOOP;
  PERFORM set_config('search_path',saved_path,true);
END
$stage146$;
