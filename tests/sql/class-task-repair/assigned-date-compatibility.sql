BEGIN TRANSACTION READ ONLY;

DO $test$
DECLARE
  preview_result jsonb;
  function_definition text;
BEGIN
  IF EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'tasks'
       AND column_name = 'assigned_date'
  ) THEN
    RAISE EXCEPTION 'Fixture must model public.tasks without assigned_date.';
  END IF;

  function_definition := pg_catalog.pg_get_functiondef(
    'public.preview_class_task_repair(text,text,text,integer)'::regprocedure
  );
  IF pg_catalog.strpos(pg_catalog.lower(function_definition), 'assigned_date') > 0 THEN
    RAISE EXCEPTION 'Compatibility preview still references tasks.assigned_date.';
  END IF;

  preview_result := public.preview_class_task_repair('admin-user', 'org-test');
  IF pg_catalog.jsonb_typeof(preview_result->'batchReports') <> 'array'
    OR pg_catalog.jsonb_typeof(preview_result->'unlinkedTaskRows') <> 'array'
    OR preview_result->'automaticRepairCandidates' <> '[]'::jsonb THEN
    RAISE EXCEPTION 'Compatibility preview returned an unexpected result: %', preview_result;
  END IF;
END
$test$;

SELECT 'assigned_date compatibility preview passed' AS result;
ROLLBACK;
