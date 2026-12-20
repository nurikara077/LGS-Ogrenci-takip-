-- 007: read-only staging check. All four rows must return true.
WITH expected(signature) AS (
  VALUES
    ('public.approve_exam_result_import_row(uuid,text,text)'),
    ('public.create_exam_result_import_once(text,timestamp with time zone,uuid,text,text,date,text,text,text,jsonb)'),
    ('public.create_exam_result_import(uuid,text,text,date,text,text,text,jsonb)'),
    ('public.update_exam_result_import_metadata(uuid,text,text,text,date)')
)
SELECT signature, coalesce(
  p.proconfig @> ARRAY['search_path=""']
  AND NOT p.prosecdef
  AND has_function_privilege('service_role', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE'),
  false
) AS ok
FROM expected LEFT JOIN pg_proc p ON p.oid = to_regprocedure(signature);
