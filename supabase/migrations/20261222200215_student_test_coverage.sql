-- 066. A published test is available only to current pupils without a valid assignment.
CREATE FUNCTION education_private.portal_missing_tests(org text, level public.education_level, target_class text, book text)
RETURNS TABLE(test_id uuid, pupil text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
  WITH covered AS MATERIALIZED (
    SELECT tt.resource_test_id,tt.student_id
    FROM public.task_tests tt
    JOIN public.tasks t ON (t.organization_id,t.education_level,t.id,t.student_id,t.resource_id)
      = (tt.organization_id,tt.education_level,tt.task_id,tt.student_id,tt.resource_id)
    WHERE tt.organization_id=org AND tt.education_level=level AND tt.resource_id=book
      AND tt.inactive_at IS NULL AND NOT t.is_deleted AND t.task_type='TEST_TARGET'
      AND NOT EXISTS (SELECT FROM public.class_task_prejoin_task_evaluations e
                      WHERE e.organization_id=org AND e.task_id=t.id)
  )
  SELECT r.id,s.id FROM public.students s
  JOIN public.users u ON u.organization_id=org AND u.id=s.user_id AND u.is_active AND u.role='STUDENT'
  JOIN public.resource_tests r ON r.organization_id=org AND r.education_level=level AND r.resource_id=book AND r.state='PUBLISHED'
  WHERE s.organization_id=org AND s.education_level=level AND s.class_id=target_class AND s.is_active
    AND NOT EXISTS (SELECT FROM covered c WHERE c.resource_test_id=r.id AND c.student_id=s.id);
$$;
REVOKE ALL ON FUNCTION education_private.portal_missing_tests(text,public.education_level,text,text)
  FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION education_private.portal_class_topic_catalog(
  org text, level public.education_level, target_class text, book text
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
  WITH coverage AS MATERIALIZED (
    SELECT test_id, count(*) AS n FROM education_private.portal_missing_tests(org,level,target_class,book)
    GROUP BY test_id
  ), topics AS MATERIALIZED (
    SELECT q.id, q.name, q.sort_order, u.name AS unit_name, u.sort_order AS unit_order
    FROM public.resource_topics AS q
    LEFT JOIN public.resource_units AS u
      ON (u.organization_id, u.education_level, u.resource_id, u.id)
        = (q.organization_id, q.education_level, q.resource_id, q.resource_unit_id)
    WHERE q.organization_id = org AND q.education_level = level AND q.resource_id = book
      AND (q.resource_unit_id IS NULL OR (u.id IS NOT NULL AND u.archived_at IS NULL))
  ), tests AS (
    SELECT r.resource_topic_id, bool_and(c.n IS NULL) AS complete, jsonb_agg(jsonb_build_object(
      'id', r.id, 'topicName', q.name, 'number', r.test_number, 'questions', r.question_count, 'revision', r.revision, 'remaining', coalesce(c.n,0)
    ) ORDER BY r.test_number, r.id) AS items
    FROM public.resource_tests AS r JOIN topics AS q ON q.id = r.resource_topic_id LEFT JOIN coverage c ON c.test_id=r.id
    WHERE r.organization_id = org AND r.education_level = level AND r.resource_id = book AND r.state = 'PUBLISHED'
    GROUP BY r.resource_topic_id
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'name', q.name, 'unitName', q.unit_name, 'assigned', coalesce(tests.complete,false),
    'tests', coalesce(tests.items, '[]'::jsonb)
  ) ORDER BY q.unit_order NULLS FIRST, q.sort_order, q.id), '[]'::jsonb)
  FROM topics AS q LEFT JOIN tests ON tests.resource_topic_id = q.id;
$$;

CREATE OR REPLACE FUNCTION education_private.portal_class_topic_assignment_create(o text, a text, l public.education_level, p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  topic_id text := p->>'topicId';
  target jsonb := p->'target';
  target_class text := target->>'recipientId';
  book text := p->>'resourceId';
  v_request_key text;
  topic jsonb;
  roster jsonb;
  grp record;
  part jsonb;
  refs jsonb := '[]';
  output jsonb;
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

  SELECT jsonb_agg(student_id ORDER BY student_id) INTO roster FROM education_private.portal_assignment_recipients(o,a,l,target);
  IF roster IS NULL OR roster IS DISTINCT FROM (SELECT jsonb_agg(s ORDER BY s) FROM jsonb_array_elements_text(p->'studentIds') s) THEN
    RAISE EXCEPTION 'Roster changed' USING ERRCODE='42501';
  END IF;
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
  IF jsonb_array_length(p->'testSelections') NOT BETWEEN 1 AND 100
    OR (SELECT count(DISTINCT v->>'resourceTestId') FROM jsonb_array_elements(p->'testSelections') v)
       <> jsonb_array_length(p->'testSelections')
    OR EXISTS (SELECT FROM jsonb_array_elements(p->'testSelections') v WHERE NOT EXISTS (
      SELECT FROM jsonb_array_elements(topic->'tests') t WHERE (t->>'remaining')::int>0 AND
      v=jsonb_build_object('resourceTestId',t->>'id','expectedRevision',t->'revision')
    )) THEN RAISE EXCEPTION 'Test selection changed' USING ERRCODE='PT409';
  END IF;

  -- One existing, scoped writer call per distinct set of missing tests, in one transaction.
  FOR grp IN
    WITH pending AS (
      SELECT m.pupil,jsonb_agg(v ORDER BY m.test_id) AS items
      FROM education_private.portal_missing_tests(o,l,target_class,book) m
      JOIN jsonb_array_elements(p->'testSelections') v ON v->>'resourceTestId'=m.test_id::text
      WHERE roster ? m.pupil GROUP BY m.pupil
    )
    SELECT items,jsonb_agg(pupil ORDER BY pupil) AS pupils FROM pending GROUP BY items ORDER BY items
  LOOP
    part:=education_private.teacher_assignment_create(o,a,l,p||jsonb_build_object(
      'requestId',gen_random_uuid(),'selectionMode','SELECTED','studentIds',grp.pupils,'testSelections',grp.items));
    refs:=refs||(part->'taskRefs');
  END LOOP;
  IF jsonb_array_length(refs)=0 THEN RAISE EXCEPTION 'No remaining tests' USING ERRCODE='PT409'; END IF;
  output:=jsonb_build_object('educationLevel',l,'requestId',v_request_key,'studentCount',jsonb_array_length(refs),
    'createdCount',jsonb_array_length(refs),'replayed',false,'taskRefs',refs);
  INSERT INTO public.homework_write_requests(organization_id,education_level,actor_id,operation,request_key,request_body,result)
    VALUES(o,l,a,'portal-assignment',v_request_key,p,output);
  RETURN output;
END;
$$;
