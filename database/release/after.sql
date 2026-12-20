SET LOCAL statement_timeout='120s';
DO $after$
DECLARE item record; changed boolean; extras text[];
BEGIN
 FOR item IN SELECT * FROM pg_temp.release_scope LOOP
   extras:=CASE WHEN item.scoped THEN ARRAY['education_level'] ELSE ARRAY[]::text[] END;
   IF item.name='weekly_plans' THEN
     extras:=extras||ARRAY['start_date','end_date','created_by_teacher_id','title'];
   END IF;
   IF item.scoped THEN
     EXECUTE format('SELECT EXISTS(SELECT FROM public.%I WHERE education_level IS DISTINCT FROM ''MIDDLE_SCHOOL'')',item.name) INTO changed;
     IF changed THEN RAISE EXCEPTION 'LEVEL_CHANGED %',item.name; END IF;
   END IF;
   EXECUTE format('WITH old_rows AS (SELECT digest FROM pg_temp.release_baseline WHERE rel=$1),
      new_rows AS (SELECT sha256(convert_to((to_jsonb(v)-$2)::text,''UTF8'')) FROM public.%I v)
      SELECT EXISTS((TABLE old_rows EXCEPT ALL TABLE new_rows)
        UNION ALL (TABLE new_rows EXCEPT ALL TABLE old_rows))',item.name)
      INTO changed USING item.name,extras;
   IF changed THEN RAISE EXCEPTION 'RECORDS_CHANGED %',item.name; END IF;
 END LOOP;
 IF EXISTS (SELECT FROM public.user_education_level_access)
 OR EXISTS (SELECT FROM education_private.yks_exam_results)
 OR EXISTS (SELECT FROM education_private.yks_import_receipts)
 OR has_table_privilege('authenticated','public.auth_sessions','SELECT')
 OR has_table_privilege('anon','public.user_education_level_access','SELECT')
 THEN RAISE EXCEPTION 'REVIEW_NEW_ACCESS'; END IF;
END $after$;
SELECT s.name AS verified_table,count(b.digest) AS verified_rows
FROM pg_temp.release_scope s LEFT JOIN pg_temp.release_baseline b ON b.rel=s.name
GROUP BY s.name ORDER BY s.name;
