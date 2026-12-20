BEGIN;

-- Use the original class batch rather than the current roster or catalogue for homework history.
CREATE FUNCTION education_private.portal_assigned_class_topic_ids(
  org text, level public.education_level, target_class text, book text
) RETURNS text[] LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
  WITH assignments AS MATERIALIZED (
    SELECT part.value FROM public.class_task_assignment_batches AS batch
    CROSS JOIN LATERAL jsonb_array_elements(batch.assignment_snapshot) AS part
    WHERE batch.organization_id = org AND batch.education_level = level
      AND batch.class_id = target_class AND part.value->>'resourceId' = book
  ), topic_ids AS (
    SELECT value->>'resourceTopicId' AS id FROM assignments
    UNION
    SELECT test.value->>'resourceTopicId' FROM assignments
    CROSS JOIN LATERAL jsonb_array_elements(coalesce(assignments.value->'tests', '[]'::jsonb)) AS test
  )
  SELECT coalesce(array_agg(id ORDER BY id), ARRAY[]::text[]) FROM topic_ids WHERE id IS NOT NULL;
$$;

-- Called only after the existing portal options function verifies the target and book.
CREATE FUNCTION education_private.portal_class_topic_catalog(
  org text, level public.education_level, target_class text, book text
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
  WITH history AS MATERIALIZED (
    SELECT education_private.portal_assigned_class_topic_ids(org, level, target_class, book) AS ids
  ), topics AS MATERIALIZED (
    SELECT q.id, q.name, q.sort_order, u.name AS unit_name, u.sort_order AS unit_order
    FROM public.resource_topics AS q
    LEFT JOIN public.resource_units AS u
      ON (u.organization_id, u.education_level, u.resource_id, u.id)
        = (q.organization_id, q.education_level, q.resource_id, q.resource_unit_id)
    WHERE q.organization_id = org AND q.education_level = level AND q.resource_id = book
      AND (q.resource_unit_id IS NULL OR (u.id IS NOT NULL AND u.archived_at IS NULL))
  ), tests AS (
    SELECT r.resource_topic_id, jsonb_agg(jsonb_build_object(
      'id', r.id, 'topicName', q.name, 'number', r.test_number, 'questions', r.question_count, 'revision', r.revision
    ) ORDER BY r.test_number, r.id) AS items
    FROM public.resource_tests AS r JOIN topics AS q ON q.id = r.resource_topic_id
    WHERE r.organization_id = org AND r.education_level = level AND r.resource_id = book AND r.state = 'PUBLISHED'
    GROUP BY r.resource_topic_id
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'name', q.name, 'unitName', q.unit_name, 'assigned', q.id = ANY(history.ids),
    'tests', coalesce(tests.items, '[]'::jsonb)
  ) ORDER BY q.unit_order NULLS FIRST, q.sort_order, q.id), '[]'::jsonb)
  FROM topics AS q CROSS JOIN history LEFT JOIN tests ON tests.resource_topic_id = q.id;
$$;

CREATE FUNCTION education_private.portal_class_topic_assignment_options(o text, a text, l public.education_level, p jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  result jsonb := education_private.package_assignment_topics(o, a, l, p);
  book text := p->>'resourceId';
  target jsonb := p->'target';
BEGIN
  IF book IS NOT NULL AND target->>'recipientType' = 'CLASS' THEN
    RETURN result || jsonb_build_object('classTopics',
      education_private.portal_class_topic_catalog(o, l, target->>'recipientId', book));
  END IF;
  RETURN result;
END;
$$;

CREATE FUNCTION education_private.portal_class_topic_assignment_create(o text, a text, l public.education_level, p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  topic_id text := p->>'topicId';
  target jsonb := p->'target';
  target_class text := target->>'recipientId';
  book text := p->>'resourceId';
  v_request_key text;
  topic jsonb;
  actual jsonb;
  expected jsonb;
BEGIN
  IF NOT (p ? 'topicId') THEN
    RETURN education_private.teacher_assignment_create(o, a, l, p);
  END IF;
  IF topic_id IS NULL OR btrim(topic_id) = '' OR book IS NULL OR target_class IS NULL
    OR target->>'recipientType' IS DISTINCT FROM 'CLASS' OR p->>'taskType' IS DISTINCT FROM 'TEST_TARGET'
    OR coalesce(p->>'selectionMode', 'ALL') <> 'ALL'
    OR l IS NULL OR p->>'requestId' IS NULL
    OR jsonb_typeof(p->'testSelections') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Geçersiz sınıf konu ödevi' USING ERRCODE = '22023';
  END IF;

  -- Take the same locks in the same order as the existing create path.
  v_request_key := (p->>'requestId')::uuid::text;
  PERFORM pg_advisory_xact_lock(hashtextextended(o || ':' || a || ':portal-assignment:' || v_request_key, 0));
  IF EXISTS (SELECT 1 FROM public.homework_write_requests AS request
    WHERE request.organization_id = o AND request.actor_id = a
      AND request.operation = 'portal-assignment' AND request.request_key = v_request_key) THEN
    -- The original writer verifies the replay payload and permission again.
    RETURN education_private.teacher_assignment_create(o, a, l, p);
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(o || ':' || target_class, 1));
  PERFORM pg_advisory_xact_lock(hashtextextended(o || ':' || target_class || ':' || book, 1935));

  PERFORM education_private.package_assignment_topics(o, a, l, jsonb_build_object('target', target, 'resourceId', book));
  SELECT item.value INTO topic
  FROM jsonb_array_elements(education_private.portal_class_topic_catalog(o, l, target_class, book)) AS item
  WHERE item.value->>'id' = topic_id;

  IF topic IS NULL THEN
    RAISE EXCEPTION 'Konu katalogda bulunamadı' USING ERRCODE = 'PT409';
  END IF;
  IF (topic->>'assigned')::boolean THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_TOPIC_CLOSED' USING ERRCODE = 'PT409';
  END IF;
  SELECT jsonb_agg(jsonb_build_object('resourceTestId', t.value->>'id', 'expectedRevision', t.value->'revision')
    ORDER BY t.value->>'id') INTO expected FROM jsonb_array_elements(topic->'tests') AS t;
  SELECT jsonb_agg(t.value ORDER BY t.value->>'resourceTestId') INTO actual FROM jsonb_array_elements(p->'testSelections') AS t;
  IF expected IS NULL OR jsonb_array_length(expected) > 100 OR expected IS DISTINCT FROM actual THEN
    RAISE EXCEPTION 'Konu testleri değişti' USING ERRCODE = 'PT409';
  END IF;

  RETURN education_private.teacher_assignment_create(o, a, l, p);
END;
$$;

CREATE OR REPLACE FUNCTION public.education_teacher_assignment_options(o text, a text, l public.education_level, p jsonb)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
  SELECT education_private.portal_class_topic_assignment_options(o, a, l, p);
$$;

CREATE OR REPLACE FUNCTION public.education_teacher_assignment_create(o text, a text, l public.education_level, p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$
  SELECT education_private.portal_class_topic_assignment_create(o, a, l, p);
$$;

REVOKE ALL ON FUNCTION education_private.portal_assigned_class_topic_ids(text,public.education_level,text,text),
  education_private.portal_class_topic_catalog(text,public.education_level,text,text),
  education_private.portal_class_topic_assignment_options(text,text,public.education_level,jsonb),
  education_private.portal_class_topic_assignment_create(text,text,public.education_level,jsonb),
  public.education_teacher_assignment_options(text,text,public.education_level,jsonb),
  public.education_teacher_assignment_create(text,text,public.education_level,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION education_private.portal_class_topic_assignment_options(text,text,public.education_level,jsonb),
  education_private.portal_class_topic_assignment_create(text,text,public.education_level,jsonb),
  public.education_teacher_assignment_options(text,text,public.education_level,jsonb),
  public.education_teacher_assignment_create(text,text,public.education_level,jsonb) TO service_role;

COMMIT;
