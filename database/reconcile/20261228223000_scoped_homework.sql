-- Isolated alternative for step 5 only. Never pair with 114602 or the staging variant.
-- Use existing postgres-owned portal entry points. No change to runtime membership,
-- the original dispatcher, table policies, grants or table defaults.
DO $migration$
DECLARE
  saved_path text := current_setting('search_path');
  item record;
  obj text;
  src text;
  ddl text;
  original text;
  target regprocedure;
  acl aclitem[];
  tab text;
  stamp text;
  level_expr constant text := 'education_private.request_claim(''lgs_education_level'')::public.education_level';
BEGIN
  PERFORM set_config('search_path','pg_catalog,pg_temp',true);
  IF current_user <> 'postgres' OR (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)
     OR NOT pg_try_advisory_xact_lock(20261228114602)
     OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='education_private'::regnamespace
        AND (starts_with(proname,'homework_146_') OR starts_with(proname,'hw146_')))
     OR EXISTS (SELECT FROM pg_class WHERE relnamespace='education_private'::regnamespace AND starts_with(relname,'hw146_'))
     THEN RAISE EXCEPTION '146 unexpected executor, lock or layout'; END IF;

  -- Filter every base relation used by the pinned invoker routines. The table
  -- owner does not rely on runtime RLS. Writes must pass the same scope check.
  FOREACH tab IN ARRAY ARRAY[
    'class_resource_assignments','class_task_assignment_batches','class_task_assignment_requests',
    'classes','homework_write_requests','legacy_task_test_conversions','resource_tests',
    'resource_topics','resource_units','resources','student_class_memberships',
    'student_resource_assignments','student_test_progress','students','study_records',
    'subjects','task_tests','tasks','teacher_class_relations','teacher_student_relations','teachers','users'
  ] LOOP
    obj := 'education_private.hw146_'||tab;
    EXECUTE format('CREATE VIEW %s WITH (security_invoker=true,security_barrier=true) AS
      SELECT * FROM public.%I WHERE organization_id=education_private.request_claim(''lgs_organization_id'')
      AND pg_catalog.current_setting(''lgs.assessment_scope'',true)=''on'' %s WITH CASCADED CHECK OPTION',
      obj,tab,CASE WHEN tab='users' THEN '' ELSE 'AND education_level='||level_expr END);
    IF tab IN ('class_task_assignment_batches','class_task_assignment_requests','homework_write_requests',
               'student_test_progress','study_records','task_tests','tasks') THEN
      EXECUTE format('ALTER VIEW %s ALTER COLUMN education_level SET DEFAULT %s',obj,level_expr);
    END IF;
    EXECUTE 'REVOKE ALL ON '||obj||' FROM PUBLIC, anon, authenticated, service_role';
    IF EXISTS (SELECT FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
               WHERE c.oid=obj::regclass AND a.grantee<>c.relowner) THEN
      RAISE EXCEPTION '146 unexpected view grant';
    END IF;
  END LOOP;

  -- Copy only the closed call graph. Reject drift before rewriting any body.
  -- The prejoin evaluation view is already read by organization and validated task id.
  FOR item IN SELECT * FROM (VALUES
    ('test_homework_actor_role','8289dd6af39331210320f2331795ad3a3fbde72283f947c1425c78d65f798012'),
    ('test_homework_teacher_scope','ffb40f1766c836af885cbaef23c5f24d5fe92973d64a903eced700058b1e6c00'),
    ('test_homework_catalog_snapshot','7deb358bc12e0bb16449eb859440fcbfde3af7eb3f1db7f6c04b670646ddd7a8'),
    ('test_homework_closed_topics','885865b0d3295d7f4e8c5345b098522ce67b5605c8f66c89c6d770c26834f7a9'),
    ('test_homework_details','aea054838529904bcbdb00152af318d59c3ecc22eb53d17b02ee187a81d4441e'),
    ('test_homework_request','7af0ba09701015a858c1e98f199536b2afdf6246e00178f3dab286ab7079f56d'),
    ('test_homework_approval','812f438ded11963b04e35fc4b42b506b400c90966517537b07e9be348b0b2b23'),
    ('test_homework_create','2fc1e2fd98da2c9002de482d98d45837b5f52eb65ca1a3dd9d07502c495fd1a2'),
    ('test_homework_manage','8cb983e1ea0dfb637a283acf42af1d5ab61922014d12c9895d618f357d0c8c37'),
    ('test_homework_submit','b2be6bdcccc22111024b2c0c258f4355cae57d9dc8250d61c537850f42447e9d'),
    ('assessment_rpc','e175111b7d492c399288e490766726a5cd44e8277c672be0997c3cc09e67be87')
  ) AS v(fn,digest) LOOP
    SELECT pg_get_functiondef(oid) INTO STRICT ddl FROM pg_proc
      WHERE pronamespace='education_private'::regnamespace AND proname=item.fn
        AND encode(sha256(convert_to(prosrc,'UTF8')),'hex')=item.digest
        AND CASE WHEN item.fn='assessment_rpc' THEN prosecdef AND proowner='lgs_education_runtime'::regrole
                 ELSE NOT prosecdef AND proowner='postgres'::regrole END;
    ddl:=replace(ddl,'CREATE OR REPLACE FUNCTION','CREATE FUNCTION');
    ddl:=replace(ddl,' SECURITY DEFINER',' SECURITY INVOKER');
    ddl:=replace(ddl,'education_private.test_homework_','education_private.hw146_test_homework_');
    ddl:=replace(ddl,'education_private.assessment_rpc','education_private.hw146_assessment_rpc');
    ddl:=regexp_replace(ddl,'(FROM|JOIN|UPDATE|INSERT INTO) public\.(?!class_task_prejoin_task_evaluations)','\1 education_private.hw146_','gi');
    ddl:=replace(ddl,'INSERT INTO education_private.hw146_study_records (','INSERT INTO education_private.hw146_study_records AS study_records (');
    ddl:=replace(ddl,'INSERT INTO education_private.hw146_student_test_progress (','INSERT INTO education_private.hw146_student_test_progress AS student_test_progress (');
    EXECUTE ddl;
    SELECT oid::regprocedure INTO STRICT target FROM pg_proc
      WHERE pronamespace='education_private'::regnamespace AND proname='hw146_'||item.fn
        AND NOT prosecdef AND proowner='postgres'::regrole;
    EXECUTE 'REVOKE ALL ON FUNCTION '||target||' FROM PUBLIC, anon, authenticated, service_role';
    IF EXISTS (SELECT FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
               WHERE p.oid=target AND a.grantee<>p.proowner) THEN RAISE EXCEPTION '146 unexpected function grant'; END IF;
  END LOOP;
  FOR item IN SELECT * FROM (VALUES
    ('teacher_assignment_create','fb663e091a761a9462ddaf048dc0d77938615ef1ba23bc8f869567dc4c0dfb98'),
    ('student_portal_write','a5479f8eb3e3286ad52f3a37c7bde1fbe136812603706b68f06088ede59e3509'),
    ('teacher_homework_manage','b1f21789aae29e4eef3d5930899ad9023587fca90483ec1753e4c13046cdab05'),
    ('teacher_homework_approval','a525ac631d507608c5203c8d67d1cb766e97a57939820b64d68eeec0a4b86ebc')
  ) AS v(fn,digest) LOOP
    SELECT oid::regprocedure,prosrc,pg_get_functiondef(oid),proacl INTO STRICT target,src,ddl,acl
      FROM pg_proc WHERE pronamespace='education_private'::regnamespace AND proname=item.fn
      AND proowner='postgres'::regrole AND prosecdef AND proconfig=ARRAY['search_path=""'];
    original:=replace(src,'education_private.hw146_assessment_rpc(','education_private.assessment_rpc(');
    IF encode(sha256(convert_to(original,'UTF8')),'hex')<>item.digest
       OR cardinality(string_to_array(src,'education_private.assessment_rpc('))<>2 THEN
       RAISE EXCEPTION '146 caller drift %',target;
    END IF;
    EXECUTE replace(ddl,'education_private.assessment_rpc(','education_private.hw146_assessment_rpc(');
    IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=target AND proacl IS NOT DISTINCT FROM acl
      AND prosrc=replace(src,'education_private.assessment_rpc(','education_private.hw146_assessment_rpc(')) THEN
      RAISE EXCEPTION '146 caller mismatch %',target;
    END IF;
  END LOOP;
  -- Pin the exact private objects, including view defaults. Never remove later edits.
  SELECT encode(sha256(convert_to(string_agg(entry, E'\n' ORDER BY entry COLLATE "C"),'UTF8')),'hex')
    INTO stamp FROM (
      SELECT jsonb_build_array(p.proname,pg_get_functiondef(p.oid),p.proowner,p.proacl)::text AS entry
      FROM pg_proc p WHERE pronamespace='education_private'::regnamespace AND starts_with(proname,'hw146_')
      UNION ALL
      SELECT jsonb_build_array(c.relname,pg_get_viewdef(c.oid),c.relowner,c.relacl,c.reloptions,
        (SELECT jsonb_agg(pg_get_expr(d.adbin,d.adrelid) ORDER BY d.adnum) FROM pg_attrdef d WHERE d.adrelid=c.oid))::text
      FROM pg_class c WHERE relnamespace='education_private'::regnamespace AND starts_with(relname,'hw146_') AND relkind='v'
    ) AS created;
  EXECUTE format('COMMENT ON FUNCTION education_private.hw146_assessment_rpc(text,text,public.education_level,text,jsonb) IS %L',stamp);
  PERFORM set_config('search_path',saved_path,true);
END
$migration$;
