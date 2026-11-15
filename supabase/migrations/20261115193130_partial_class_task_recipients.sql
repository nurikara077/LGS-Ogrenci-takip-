DO $migration$
DECLARE
  v_legacy_definition text;
  v_legacy_replacement text;
  v_wrapper_definition text;
  v_wrapper_replacement text;
  v_roster_filter_count integer;
BEGIN
  SELECT pg_catalog.pg_get_functiondef(
    'public.create_class_tasks_atomic_legacy(text, text, text, text, text, text, jsonb)'::regprocedure
  )
    INTO v_legacy_definition;
  v_legacy_definition := pg_catalog.replace(
    pg_catalog.replace(v_legacy_definition, E'\r\n', E'\n'),
    E'\r',
    E'\n'
  );

  v_legacy_replacement := pg_catalog.replace(
    v_legacy_definition,
    'FUNCTION public.create_class_tasks_atomic_legacy(',
    'FUNCTION public.create_class_tasks_atomic_for_students_legacy('
  );
  v_legacy_replacement := pg_catalog.regexp_replace(
    v_legacy_replacement,
    '(public\.create_class_tasks_atomic_for_students_legacy\([^)]*p_assignments jsonb)',
    E'\\1,\n  p_student_ids text[]'
  );
  v_legacy_replacement := pg_catalog.regexp_replace(
    v_legacy_replacement,
    '(  v_student_id text;)',
    E'\\1\n  v_sorted_student_ids text[];'
  );
  v_legacy_replacement := pg_catalog.regexp_replace(
    v_legacy_replacement,
    E'\nBEGIN\n',
    E'\nBEGIN\n  IF p_student_ids IS NULL\n    OR pg_catalog.cardinality(p_student_ids) NOT BETWEEN 1 AND 100\n    OR pg_catalog.array_position(p_student_ids, NULL) IS NOT NULL\n    OR EXISTS (\n      SELECT 1\n      FROM pg_catalog.unnest(p_student_ids) AS recipient(student_id)\n      WHERE NULLIF(pg_catalog.btrim(recipient.student_id), '''') IS NULL\n    )\n    OR (\n      SELECT pg_catalog.count(DISTINCT recipient.student_id)\n      FROM pg_catalog.unnest(p_student_ids) AS recipient(student_id)\n    ) <> pg_catalog.cardinality(p_student_ids) THEN\n    RAISE EXCEPTION USING MESSAGE = ''TASK_ASSIGNMENT_INVALID_REQUEST'';\n  END IF;\n\n  SELECT pg_catalog.array_agg(recipient.student_id ORDER BY recipient.student_id)\n    INTO v_sorted_student_ids\n    FROM pg_catalog.unnest(p_student_ids) AS recipient(student_id);\n'
  );

  SELECT pg_catalog.count(*)::integer
    INTO v_roster_filter_count
    FROM pg_catalog.regexp_matches(
      v_legacy_replacement,
      'AND students\.class_id::text = p_class_id[[:space:]]+AND students\.is_active = true',
      'g'
    );
  IF v_roster_filter_count < 5 THEN
    RAISE EXCEPTION 'Partial-recipient migration could not identify all active-roster queries (%).',
      v_roster_filter_count;
  END IF;
  v_legacy_replacement := pg_catalog.regexp_replace(
    v_legacy_replacement,
    '(AND students\.class_id::text = p_class_id[[:space:]]+AND students\.is_active = true)',
    E'\\1\n       AND students.id::text = ANY(v_sorted_student_ids)',
    'g'
  );

  v_legacy_replacement := pg_catalog.regexp_replace(
    v_legacy_replacement,
    '(''assignments'', p_assignments)[[:space:]]*(\)::text)',
    E'\\1,\n      ''studentIds'', pg_catalog.to_jsonb(v_sorted_student_ids)\n    \\2'
  );
  v_legacy_replacement := pg_catalog.regexp_replace(
    v_legacy_replacement,
    'IF v_student_count = 0 THEN[[:space:]]+RAISE EXCEPTION USING MESSAGE = ''TASK_ASSIGNMENT_NO_ACTIVE_STUDENTS'';[[:space:]]+END IF;',
    E'IF v_student_count <> pg_catalog.cardinality(v_sorted_student_ids) THEN\n    RAISE EXCEPTION USING MESSAGE = ''TASK_ASSIGNMENT_RECIPIENT_INVALID'';\n  END IF;'
  );

  IF pg_catalog.strpos(v_legacy_replacement, 'p_student_ids text[]') = 0
    OR pg_catalog.strpos(v_legacy_replacement, 'v_sorted_student_ids') = 0
    OR pg_catalog.strpos(v_legacy_replacement, '''studentIds''') = 0
    OR pg_catalog.strpos(v_legacy_replacement, 'TASK_ASSIGNMENT_RECIPIENT_INVALID') = 0 THEN
    RAISE EXCEPTION 'Partial-recipient migration failed to extend the legacy atomic function.';
  END IF;

  EXECUTE v_legacy_replacement;

  SELECT pg_catalog.pg_get_functiondef(
    'public.create_class_tasks_atomic(text, text, text, text, text, text, jsonb)'::regprocedure
  )
    INTO v_wrapper_definition;
  v_wrapper_definition := pg_catalog.replace(
    pg_catalog.replace(v_wrapper_definition, E'\r\n', E'\n'),
    E'\r',
    E'\n'
  );
  v_wrapper_replacement := pg_catalog.replace(
    v_wrapper_definition,
    'FUNCTION public.create_class_tasks_atomic(',
    'FUNCTION public.create_class_tasks_atomic_for_students('
  );
  v_wrapper_replacement := pg_catalog.regexp_replace(
    v_wrapper_replacement,
    '(public\.create_class_tasks_atomic_for_students\([^)]*p_assignments jsonb)',
    E'\\1,\n  p_student_ids text[]'
  );
  v_wrapper_replacement := pg_catalog.replace(
    v_wrapper_replacement,
    'public.create_class_tasks_atomic_legacy(',
    'public.create_class_tasks_atomic_for_students_legacy('
  );
  v_wrapper_replacement := pg_catalog.regexp_replace(
    v_wrapper_replacement,
    '(public\.create_class_tasks_atomic_for_students_legacy\([^)]*p_assignments)[[:space:]]*\)',
    E'\\1,\n    p_student_ids\n  )'
  );

  IF pg_catalog.strpos(v_wrapper_replacement, 'p_student_ids text[]') = 0
    OR pg_catalog.strpos(v_wrapper_replacement, 'public.create_class_tasks_atomic_for_students_legacy(') = 0
    OR pg_catalog.strpos(v_wrapper_replacement, E'    p_student_ids\n  );') = 0 THEN
    RAISE EXCEPTION 'Partial-recipient migration failed to extend the snapshot wrapper.';
  END IF;
  EXECUTE v_wrapper_replacement;
END;
$migration$;

REVOKE ALL ON FUNCTION public.create_class_tasks_atomic_for_students_legacy(
  text, text, text, text, text, text, jsonb, text[]
) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_class_tasks_atomic_for_students(
  text, text, text, text, text, text, jsonb, text[]
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_class_tasks_atomic_for_students_legacy(
  text, text, text, text, text, text, jsonb, text[]
) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_class_tasks_atomic_for_students(
  text, text, text, text, text, text, jsonb, text[]
) TO service_role;
