-- 089: private portal storage. No direct client policies or new grants.
DO $rls089$
DECLARE
  target regclass;
  owner_id oid;
BEGIN
  PERFORM pg_catalog.set_config('lock_timeout','3s',true);
  LOCK TABLE education_private.catalogue_attempts, education_private.reported_exam_points,
    education_private.resource_editions IN ACCESS EXCLUSIVE MODE;
  FOREACH target IN ARRAY ARRAY[
    'education_private.catalogue_attempts'::regclass,
    'education_private.reported_exam_points'::regclass,
    'education_private.resource_editions'::regclass
  ] LOOP
    SELECT relowner INTO STRICT owner_id FROM pg_catalog.pg_class
      WHERE oid=target AND relkind='r' AND NOT relforcerowsecurity;
    IF EXISTS (SELECT FROM pg_catalog.pg_policy WHERE polrelid=target)
      OR EXISTS (SELECT FROM pg_catalog.pg_roles r WHERE r.rolname IN ('anon','authenticated')
        AND (pg_catalog.has_any_column_privilege(r.oid,target,'SELECT,INSERT,UPDATE,REFERENCES')
          OR pg_catalog.has_table_privilege(r.oid,target,'DELETE,TRUNCATE,TRIGGER')
          OR pg_catalog.pg_has_role(r.oid,owner_id,'USAGE') OR r.rolbypassrls OR r.rolsuper))
      THEN RAISE EXCEPTION '089: unexpected policy or client access on %',target; END IF;
    IF EXISTS (
      SELECT FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_class c ON c.oid=target
      WHERE p.pronamespace IN ('education_private'::regnamespace,'public'::regnamespace)
        AND p.prokind='f' AND pg_catalog.strpos(pg_catalog.lower(p.prosrc),'education_private.'||c.relname)>0
        AND (NOT p.prosecdef OR p.proowner<>owner_id)
    ) THEN RAISE EXCEPTION '089: review function ownership for %',target; END IF;
  END LOOP;
  ALTER TABLE education_private.catalogue_attempts ENABLE ROW LEVEL SECURITY;
  ALTER TABLE education_private.reported_exam_points ENABLE ROW LEVEL SECURITY;
  ALTER TABLE education_private.resource_editions ENABLE ROW LEVEL SECURITY;
END $rls089$;
