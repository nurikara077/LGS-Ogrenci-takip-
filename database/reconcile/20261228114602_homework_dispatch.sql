-- 146 / 20261228114602. Scoped homework dispatch for the 28 December snapshot.
-- Manual, single atomic statement. Run only with existing authority over both owners.
DO $migration$
DECLARE
  item record;
  sig constant text := '(text,text,public.education_level,jsonb)';
  rpc constant regprocedure := 'education_private.assessment_rpc(text,text,public.education_level,text,jsonb)'::regprocedure;
  saved_path text := current_setting('search_path');
  caller regprocedure;
  helper text;
  params text;
  original text;
  scoped text;
  source text;
  body text;
  definition text;
  expected text;
  owner_id oid;
  prior_acl aclitem[];
BEGIN
  PERFORM set_config('search_path','pg_catalog,pg_temp',true);
  IF NOT pg_try_advisory_xact_lock(20261228114602) THEN
    RAISE EXCEPTION '146 busy';
  END IF;
  IF NOT EXISTS (
    SELECT FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner
    WHERE p.oid=rpc AND r.rolname='lgs_education_runtime' AND NOT r.rolsuper
      AND NOT r.rolcanlogin AND NOT r.rolbypassrls AND p.prosecdef
      AND p.prorettype='jsonb'::regtype AND p.proconfig @> ARRAY['search_path=""','row_security=on']
      AND encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')='e175111b7d492c399288e490766726a5cd44e8277c672be0997c3cc09e67be87'
  ) OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('postgres','anon','authenticated','service_role')
               AND has_function_privilege(oid,rpc,'EXECUTE')) THEN
    RAISE EXCEPTION '146 unexpected dispatcher or permissions';
  END IF;

  FOR item IN SELECT * FROM (VALUES
    ('teacher_assignment_create','create','fb663e091a761a9462ddaf048dc0d77938615ef1ba23bc8f869567dc4c0dfb98'),
    ('student_portal_write','submit','a5479f8eb3e3286ad52f3a37c7bde1fbe136812603706b68f06088ede59e3509'),
    ('teacher_homework_manage','manage','b1f21789aae29e4eef3d5930899ad9023587fca90483ec1753e4c13046cdab05'),
    ('teacher_homework_approval','approval','a525ac631d507608c5203c8d67d1cb766e97a57939820b64d68eeec0a4b86ebc')
  ) AS v(routine,action,digest) LOOP
    caller := ('education_private.'||item.routine||CASE WHEN item.action='approval'
      THEN '(text,text,public.education_level,text,text,boolean)' ELSE sig END)::regprocedure;
    helper := 'education_private.homework_146_'||item.action;
    params := CASE WHEN item.action='approval' THEN '(p_org,p_actor,p_level,' ELSE '(o,a,l,' END;
    original := 'education_private.assessment_rpc'||params||quote_literal('test_homework_'||item.action)||',';
    scoped := helper||params;
    body := format('SELECT education_private.assessment_rpc($1,$2,$3,%L,$4)', 'test_homework_'||item.action);
    SELECT prosrc,pg_get_functiondef(oid),proowner,proacl
      INTO STRICT source,definition,owner_id,prior_acl FROM pg_proc
      WHERE oid=caller AND prosecdef AND proowner='postgres'::regrole
      AND proconfig=ARRAY['search_path=""'] AND prorettype='jsonb'::regtype;
    IF cardinality(string_to_array(source,original))<>2
       OR encode(sha256(convert_to(source,'UTF8')),'hex')<>item.digest THEN
      RAISE EXCEPTION '146 unexpected body for %',caller;
    END IF;
    IF EXISTS (SELECT FROM pg_proc WHERE pronamespace='education_private'::regnamespace
               AND proname='homework_146_'||item.action) THEN
      RAISE EXCEPTION '146 helper already present %',helper;
    END IF;
    EXECUTE format('CREATE FUNCTION %s%s RETURNS jsonb LANGUAGE sql SECURITY DEFINER
                    SET search_path=pg_catalog,pg_temp AS %L',helper,sig,body);
    EXECUTE 'ALTER FUNCTION '||helper||sig||' OWNER TO lgs_education_runtime';
    EXECUTE 'REVOKE ALL ON FUNCTION '||helper||sig||' FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION '||helper||sig||' TO postgres';
    IF EXISTS (SELECT FROM pg_roles WHERE NOT rolsuper AND
      has_function_privilege(oid,(helper||sig)::regprocedure,'EXECUTE')
        IS DISTINCT FROM (rolname IN ('postgres','lgs_education_runtime'))) THEN
      RAISE EXCEPTION '146 unexpected helper permissions %',helper;
    END IF;
    expected := replace(source,original,scoped);
    EXECUTE replace(definition,original,scoped);
    IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=caller AND prosrc=expected
      AND proowner=owner_id AND proacl IS NOT DISTINCT FROM prior_acl AND prosecdef
      AND proconfig=ARRAY['search_path=""']) THEN
      RAISE EXCEPTION '146 caller mismatch %',caller;
    END IF;
  END LOOP;
  PERFORM set_config('search_path',saved_path,true);
END
$migration$;
