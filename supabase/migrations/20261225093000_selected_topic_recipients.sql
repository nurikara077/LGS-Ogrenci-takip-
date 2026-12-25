CREATE OR REPLACE FUNCTION education_private.portal_target_missing_tests(org text, level public.education_level, target_class text, book text, individual text)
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
    UNION ALL
    -- A legacy topic assignment covers the whole topic, not a similarly named book.
    SELECT r.id,t.student_id
    FROM public.tasks t JOIN public.resource_tests r
      ON (r.organization_id,r.education_level,r.resource_id,r.resource_topic_id)
       = (t.organization_id,t.education_level,t.resource_id,t.resource_topic_id)
    WHERE t.organization_id=org AND t.education_level=level AND t.resource_id=book
      AND NOT t.is_deleted AND t.task_type='TOPIC_TARGET' AND r.state='PUBLISHED'
      AND NOT EXISTS (SELECT FROM public.class_task_prejoin_task_evaluations e
                      WHERE e.organization_id=org AND e.task_id=t.id)
  )
  SELECT r.id,s.id FROM public.students s
  JOIN public.users u ON u.organization_id=org AND u.id=s.user_id AND u.is_active AND u.role='STUDENT'
  JOIN public.resource_tests r ON r.organization_id=org AND r.education_level=level AND r.resource_id=book AND r.state='PUBLISHED'
  WHERE s.organization_id=org AND s.education_level=level AND ((individual IS NULL AND s.class_id=target_class) OR s.id=individual) AND s.is_active
    AND NOT EXISTS (SELECT FROM covered c WHERE c.resource_test_id=r.id AND c.student_id=s.id);
$$;

-- 109. Retain the original request, permission, lock and coverage checks.
CREATE OR REPLACE FUNCTION education_private.portal_target_catalog(
  org text, level public.education_level, target_class text, book text, individual text
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
  WITH coverage AS MATERIALIZED (
    SELECT test_id, count(*) AS n, jsonb_agg(pupil ORDER BY pupil) AS missing FROM education_private.portal_target_missing_tests(org,level,target_class,book,individual)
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
      'id', r.id, 'topicName', q.name, 'number', r.test_number, 'questions', r.question_count, 'revision', r.revision, 'remaining', coalesce(c.n,0),
      'missingStudentIds', coalesce(c.missing,'[]'::jsonb)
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
  individual text := CASE WHEN target->>'recipientType'='STUDENT' THEN target->>'recipientId' END;
  check_day date := (p->>'controlDate')::date;
  previous_guard text;
  changed int;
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
    OR coalesce(target->>'recipientType','') NOT IN ('CLASS','STUDENT')
    OR (check_day IS NOT NULL AND check_day < (p->>'dueDate')::date) OR p->>'taskType' IS DISTINCT FROM 'TEST_TARGET'
    OR (p ? 'selectionMode' AND coalesce(p->>'selectionMode','') NOT IN ('ALL','SELECTED'))
    OR (p->>'selectionMode'='SELECTED' AND target->>'recipientType'<>'CLASS')
    OR jsonb_typeof(p->'studentIds') IS DISTINCT FROM 'array'
    OR l IS NULL OR p->>'requestId' IS NULL
    OR jsonb_typeof(p->'testSelections') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Geçersiz konu ödevi' USING ERRCODE = '22023';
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
  IF individual IS NOT NULL THEN
    SELECT s.class_id INTO target_class FROM public.students s
      WHERE s.organization_id=o AND s.education_level=l AND s.id=individual AND s.is_active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Student unavailable' USING ERRCODE='42501'; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(o || ':' || target_class, 1));
  PERFORM pg_advisory_xact_lock(hashtextextended(o || ':' || target_class || ':' || book, 1935));

  SELECT jsonb_agg(student_id ORDER BY student_id) INTO roster FROM education_private.portal_assignment_recipients(o,a,l,target);
  IF roster IS NULL OR jsonb_array_length(p->'studentIds') NOT BETWEEN 1 AND 100
     OR EXISTS (SELECT FROM jsonb_array_elements(p->'studentIds') j WHERE jsonb_typeof(j)<>'string')
     OR (SELECT count(DISTINCT s) FROM jsonb_array_elements_text(p->'studentIds') s)
        <> jsonb_array_length(p->'studentIds') THEN
    RAISE EXCEPTION 'Invalid roster' USING ERRCODE='42501';
  END IF;
  IF p->>'selectionMode'='SELECTED' THEN
    IF NOT (roster @> (p->'studentIds')) THEN
      RAISE EXCEPTION 'Student outside authorized roster' USING ERRCODE='42501';
    END IF;
    SELECT jsonb_agg(s ORDER BY s) INTO roster FROM jsonb_array_elements_text(p->'studentIds') s;
  ELSIF roster IS DISTINCT FROM (SELECT jsonb_agg(s ORDER BY s) FROM jsonb_array_elements_text(p->'studentIds') s) THEN
    RAISE EXCEPTION 'Roster changed' USING ERRCODE='42501';
  END IF;
  -- Use a stable order for overlapping class and individual submissions.
  PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(o,s,book)::text, 67))
    FROM jsonb_array_elements_text(roster) s ORDER BY s;
  PERFORM education_private.package_assignment_topics(o, a, l, jsonb_build_object('target', target, 'resourceId', book));
  SELECT item.value INTO topic
  FROM jsonb_array_elements(education_private.portal_target_catalog(o, l, target_class, book, individual)) AS item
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
      FROM education_private.portal_target_missing_tests(o,l,target_class,book,individual) m
      JOIN jsonb_array_elements(p->'testSelections') v ON v->>'resourceTestId'=m.test_id::text
      WHERE roster ? m.pupil GROUP BY m.pupil
    )
    SELECT items,jsonb_agg(pupil ORDER BY pupil) AS pupils FROM pending GROUP BY items ORDER BY items
  LOOP
    part:=education_private.teacher_assignment_create(o,a,l,p||jsonb_build_object(
      'requestId',gen_random_uuid(),'selectionMode',CASE WHEN individual IS NULL THEN 'SELECTED' ELSE 'ALL' END,'studentIds',grp.pupils,'testSelections',grp.items));
    refs:=refs||(part->'taskRefs');
  END LOOP;
  IF jsonb_array_length(refs)=0 THEN RAISE EXCEPTION 'No remaining tests' USING ERRCODE='PT409'; END IF;
  -- Only rows returned by this transaction's fresh writes may get a control date.
  IF check_day IS NOT NULL THEN
    previous_guard:=current_setting('app.test_homework_task_write',true);
    PERFORM set_config('app.test_homework_task_write','on',true);
    UPDATE public.tasks t SET control_date=check_day
    FROM jsonb_array_elements(refs) ref
    WHERE t.organization_id=o AND t.education_level=l AND t.resource_id=book
      AND t.student_id=ref->>'studentId' AND t.id=ref->>'taskId'
      AND t.teacher_id=target->>'teacherId' AND t.task_type='TEST_TARGET';
    GET DIAGNOSTICS changed=ROW_COUNT;
    PERFORM set_config('app.test_homework_task_write',coalesce(previous_guard,'off'),true);
    IF changed<>jsonb_array_length(refs) THEN RAISE EXCEPTION 'Control date mismatch' USING ERRCODE='PT409'; END IF;
  END IF;
  output:=jsonb_build_object('educationLevel',l,'requestId',v_request_key,'studentCount',jsonb_array_length(refs),
    'createdCount',jsonb_array_length(refs),'replayed',false,'taskRefs',refs);
  INSERT INTO public.homework_write_requests(organization_id,education_level,actor_id,operation,request_key,request_body,result)
    VALUES(o,l,a,'portal-assignment',v_request_key,p,output);
  RETURN output;
END;
$$;

-- Keep the existing scoped preview (including packages and counters). Add labels
-- only to the very same visible task IDs. No write or delete permissions change.
ALTER FUNCTION education_private.teacher_homework_preview(text,text,public.education_level)
 RENAME TO teacher_homework_preview_before_109;
CREATE FUNCTION education_private.teacher_homework_preview(p_org text,p_actor text,p_level public.education_level)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
 result jsonb;
 enriched jsonb;
BEGIN
 result:=education_private.teacher_homework_preview_before_109(p_org,p_actor,p_level);
 IF jsonb_typeof(result->'tasks') IS DISTINCT FROM 'array' THEN RETURN result; END IF;
 SELECT jsonb_agg(CASE WHEN c.id IS NULL THEN row_data ELSE row_data ||
   jsonb_build_object('batchId',b.id,'batchClassName',c.name) END ORDER BY pos)
 INTO enriched
 FROM jsonb_array_elements(result->'tasks') WITH ORDINALITY AS listed(row_data,pos)
 LEFT JOIN public.tasks t ON t.organization_id=p_org AND t.education_level=p_level
   AND t.id=row_data->>'id' AND t.student_id=row_data->>'studentId' AND NOT t.is_deleted
 LEFT JOIN public.class_task_assignment_batches b ON b.organization_id=p_org AND b.education_level=p_level
   AND b.id=t.class_assignment_batch_id AND b.teacher_id=t.teacher_id AND b.subject_id=t.subject_id
 LEFT JOIN public.classes c ON c.organization_id=p_org AND c.education_level=p_level AND c.id=b.class_id;
 RETURN jsonb_set(result,'{tasks}',coalesce(enriched,'[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION education_private.teacher_homework_preview(text,text,public.education_level)
 FROM PUBLIC,anon,authenticated,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_homework_preview(text,text,public.education_level) TO service_role;
