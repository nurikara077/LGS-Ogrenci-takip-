-- 050: read-only catalog review. Returns metadata only. No grant or policy changes.
-- Empty detail sets do not certify the deployment. Check coverage first.
WITH clients AS (
  SELECT rolname,oid,rolsuper,rolbypassrls FROM pg_catalog.pg_roles
  WHERE rolname IN ('anon','authenticated')
), tabs AS (
  SELECT c.oid,c.relrowsecurity,c.relowner,n.nspname||'.'||c.relname AS obj,
         EXISTS (SELECT FROM pg_catalog.pg_policy p WHERE p.polrelid=c.oid) AS policies
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname IN ('public','education_private') AND c.relkind IN ('r','p')
), funcs AS (
  SELECT p.oid,p.proname,p.proconfig,p.prosecdef,
         n.nspname||'.'||p.proname||'('||oidvectortypes(p.proargtypes)||')' AS obj,
         n.nspname='education_private' OR left(p.proname,10)='education_' AS portal,
         n.nspname='public' AND left(p.proname,10)='education_' AS api
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname IN ('public','education_private') AND p.prokind='f'
), required(sig) AS (
  VALUES ('teacher_homework_preview(text,text,public.education_level)'),
         ('teacher_homework_create(text,text,public.education_level,jsonb)'),
         ('teacher_homework_approval(text,text,public.education_level,text,text,boolean)')
), report AS (
  SELECT 'coverage' AS check_name,'roles' AS subject,count(*)::text AS detail
    FROM pg_catalog.pg_roles WHERE rolname IN ('anon','authenticated','service_role')
  UNION ALL SELECT 'coverage','tables',count(*)::text FROM tabs
  UNION ALL SELECT 'coverage','portal_functions',count(*)::text FROM funcs WHERE portal
  UNION ALL SELECT 'coverage','public_portal_api',count(*)::text FROM funcs WHERE api
  UNION ALL SELECT 'coverage','rls_without_policies',count(*)::text FROM tabs WHERE relrowsecurity AND NOT policies
  UNION ALL SELECT 'role_bypasses_rls',rolname,'review' FROM clients WHERE rolsuper OR rolbypassrls
  UNION ALL SELECT 'client_owner',t.obj,c.rolname FROM tabs t CROSS JOIN clients c
    WHERE pg_has_role(c.oid,t.relowner,'USAGE')
  UNION ALL SELECT 'rls_off',obj,'review' FROM tabs WHERE NOT relrowsecurity
  UNION ALL SELECT 'client_table',t.obj,c.rolname||' '||v.priv
    FROM tabs t CROSS JOIN clients c CROSS JOIN
      (VALUES ('TRUNCATE'),('TRIGGER'),('REFERENCES'),('SELECT'),('INSERT'),('UPDATE'),('DELETE')) v(priv)
    WHERE CASE WHEN v.priv IN ('REFERENCES','SELECT','INSERT','UPDATE')
      THEN has_any_column_privilege(c.oid,t.oid,v.priv)
      ELSE has_table_privilege(c.oid,t.oid,v.priv) END
  UNION ALL SELECT 'client_execute',f.obj,c.rolname FROM funcs f CROSS JOIN clients c
    WHERE (f.portal OR f.prosecdef OR f.proname='rls_auto_enable'
      OR f.proname IN ('create_exam_result_import','create_exam_result_import_once',
                       'approve_exam_result_import_row','update_exam_result_import_metadata'))
      AND has_function_privilege(c.oid,f.oid,'EXECUTE')
  UNION ALL SELECT 'public_rls_auto_execute',f.obj,'PUBLIC' FROM funcs f
    JOIN pg_catalog.pg_proc p ON p.oid=f.oid
    WHERE f.oid=to_regprocedure('public.rls_auto_enable()') AND EXISTS (
      SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
      WHERE acl.grantee=0 AND acl.privilege_type='EXECUTE')
  UNION ALL SELECT 'no_fixed_path',f.obj,CASE WHEN f.prosecdef THEN 'definer' ELSE 'invoker' END
    FROM funcs f WHERE NOT EXISTS (SELECT FROM unnest(f.proconfig) cfg WHERE cfg LIKE 'search_path=%')
  UNION ALL SELECT 'service_api_missing',f.obj,'review' FROM funcs f WHERE f.api
    AND has_function_privilege(to_regrole('service_role'),f.oid,'EXECUTE') IS NOT TRUE
  UNION ALL SELECT 'homework_service',s.name,
    CASE WHEN to_regtype('public.education_level') IS NULL THEN 'type_missing'
         WHEN to_regprocedure(s.name) IS NULL THEN 'function_missing'
         WHEN has_schema_privilege(to_regrole('service_role'),to_regnamespace(s.ns),'USAGE') IS TRUE
          AND has_function_privilege(to_regrole('service_role'),to_regprocedure(s.name),'EXECUTE') IS TRUE
           THEN 'ok' ELSE 'review' END
    FROM required r CROSS JOIN LATERAL (VALUES ('public','public.education_'||r.sig),
      ('education_private','education_private.'||r.sig)) s(ns,name)
  UNION ALL SELECT 'rls_auto_enable','public.rls_auto_enable()',
    CASE WHEN to_regprocedure('public.rls_auto_enable()') IS NULL THEN 'absent'
         WHEN EXISTS (SELECT FROM pg_catalog.pg_event_trigger e WHERE e.evtname='ensure_rls'
           AND e.evtfoid=to_regprocedure('public.rls_auto_enable()') AND e.evtenabled IN ('O','A')
           AND e.evtevent='ddl_command_end') THEN 'linked' ELSE 'review' END
)
SELECT check_name,subject,detail FROM report ORDER BY 1,2,3;
