-- Reverse only the isolated scoped alternative. No cascade.
DO $migration$
DECLARE
  saved_path text := current_setting('search_path');
  item record;
  stamp text;
  src text;
  ddl text;
  original text;
  target regprocedure;
  acl aclitem[];
BEGIN
  PERFORM set_config('search_path','pg_catalog,pg_temp',true);
  IF current_user <> 'postgres' OR NOT pg_try_advisory_xact_lock(20261228114602) THEN RAISE EXCEPTION '146 executor or lock'; END IF;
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
  IF stamp IS NULL OR stamp IS DISTINCT FROM obj_description(
      'education_private.hw146_assessment_rpc(text,text,public.education_level,text,jsonb)'::regprocedure,'pg_proc') THEN
    RAISE EXCEPTION '146 scoped object drift' USING ERRCODE='P7146';
  END IF;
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
       OR cardinality(string_to_array(src,'education_private.hw146_assessment_rpc('))<>2 THEN
       RAISE EXCEPTION '146 caller drift %',target;
    END IF;
    EXECUTE replace(ddl,'education_private.hw146_assessment_rpc(','education_private.assessment_rpc(');
    IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=target AND proacl IS NOT DISTINCT FROM acl
      AND prosrc=replace(src,'education_private.hw146_assessment_rpc(','education_private.assessment_rpc(')) THEN
      RAISE EXCEPTION '146 caller mismatch %',target;
    END IF;
  END LOOP;
  FOR item IN SELECT oid::regprocedure AS sig FROM pg_proc
    WHERE pronamespace='education_private'::regnamespace AND starts_with(proname,'hw146_')
  LOOP
    EXECUTE 'DROP FUNCTION '||item.sig||' RESTRICT';
  END LOOP;
  FOR item IN SELECT oid::regclass AS obj FROM pg_class
    WHERE relnamespace='education_private'::regnamespace AND starts_with(relname,'hw146_') AND relkind='v'
  LOOP
    EXECUTE 'DROP VIEW '||item.obj||' RESTRICT';
  END LOOP;
  PERFORM set_config('search_path',saved_path,true);
END
$migration$;
