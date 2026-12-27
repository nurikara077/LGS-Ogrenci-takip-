-- 111. Preserve the original scope checks and the locked token recheck.
DO $patch$
DECLARE f text; g text; private_scope boolean;
BEGIN
 -- 110 has two byte-exact representations in Git checkouts. Reject missing or changed bodies.
 IF NOT EXISTS (
   SELECT 1 FROM pg_proc
   WHERE oid='education_private.portal_homework_manage_group(text,text,public.education_level,text)'::regprocedure
     AND md5(prosrc) IN ('5b09a61b75b0b9f8c5d49fb78a83cb6a', 'b014f614f4d5698fb78b595b99051f39')
 ) THEN RAISE EXCEPTION 'Group resolver changed'; END IF;
 SELECT pg_get_functiondef(oid) INTO f FROM pg_proc WHERE pronamespace='education_private'::regnamespace AND proname='teacher_homework_management' AND md5(prosrc) IN ('4e24a17e68b8790179acf5a0dc5b3703','e49c7e7aa891a3cf1fdf9b1103d2f4fc');
 private_scope:=position('education_private.test_homework_teacher_scope(' in f)>0;
 g:=replace(f,'can_edit:=can_edit AND can_delete', $edit$can_edit:=can_edit AND (seed.class_assignment_batch_id IS NULL OR n=(
 SELECT count(*) FROM public.tasks tx WHERE tx.organization_id=o AND tx.education_level=l
 AND tx.class_assignment_batch_id=seed.class_assignment_batch_id AND NOT tx.is_deleted))
 AND can_delete$edit$);
 IF g IS NOT DISTINCT FROM f THEN RAISE EXCEPTION 'Preview changed'; END IF;
 EXECUTE g;
 SELECT pg_get_functiondef(oid) INTO f FROM pg_proc WHERE pronamespace='education_private'::regnamespace AND proname='teacher_homework_manage' AND md5(prosrc)='1273c0b47b032bf7133828aabeb6053d';
 g:=replace(f,$old$IF seed.task_type='TEST_TARGET' THEN$old$,$write$IF seed.task_type='TEST_TARGET' AND op='DELETE' AND seed.class_assignment_batch_id IS NOT NULL AND EXISTS (
   SELECT FROM public.tasks other WHERE other.organization_id=o AND other.education_level=l
   AND other.class_assignment_batch_id=seed.class_assignment_batch_id AND NOT other.is_deleted
   AND NOT (other.id=ANY(ids))) THEN
   -- The whole-batch writer cannot accept a subset. Only touch locked, revalidated rows.
   DECLARE prev text := current_setting('app.test_homework_task_write',true);
   BEGIN
     PERFORM set_config('app.test_homework_task_write','on',true);
     UPDATE public.tasks t SET is_deleted=true,updated_at=now()
     WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids)
       AND t.class_assignment_batch_id=seed.class_assignment_batch_id AND NOT t.is_deleted
       AND t.task_type='TEST_TARGET' AND t.resource_id IS NOT DISTINCT FROM seed.resource_id
       AND public.test_homework_teacher_scope(o,a,t.teacher_id,t.student_id,t.subject_id)
       AND t.status='PLANNED' AND NOT t.is_completed AND t.student_completed_at IS NULL
       AND t.teacher_verified_at IS NULL AND t.verification_status='PENDING' AND t.weekly_plan_id IS NULL
       AND NOT EXISTS (SELECT FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.task_id=t.id AND NOT r.is_deleted)
       AND NOT EXISTS (SELECT FROM public.student_test_progress r WHERE r.organization_id=o AND r.education_level=l AND r.task_id=t.id)
       AND NOT EXISTS (SELECT FROM public.class_task_prejoin_task_evaluations r WHERE r.organization_id=o AND r.task_id=t.id);
     GET DIAGNOSTICS count_updated=ROW_COUNT;
     PERFORM set_config('app.test_homework_task_write',coalesce(prev,'off'),true);
     IF count_updated<>cardinality(ids) THEN RAISE EXCEPTION 'Assignment changed' USING ERRCODE='PT409'; END IF;
   END;
 ELSIF seed.task_type='TEST_TARGET' THEN$write$);
 IF g IS NOT DISTINCT FROM f THEN RAISE EXCEPTION 'Writer changed'; END IF;
 IF private_scope THEN
   g:=replace(g,'public.test_homework_teacher_scope(','education_private.test_homework_teacher_scope(');
 END IF;
 EXECUTE g;
END $patch$;
CREATE OR REPLACE FUNCTION education_private.portal_homework_manage_group(o text, a text, l public.education_level, p_task text)
 RETURNS SETOF public.tasks
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE seed public.tasks; stored jsonb; batch public.class_task_assignment_batches; ids text[]; stored_ids text[];
BEGIN
 SELECT t.* INTO seed FROM public.tasks t JOIN education_private.portal_visible_homework(o,a,l) v ON v.task_id=t.id
   WHERE t.organization_id=o AND t.education_level=l AND t.id=p_task;
 IF NOT FOUND THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM education_private.homework_package_items i WHERE i.organization_id=o AND i.education_level=l AND i.task_id=p_task) THEN RETURN; END IF;
 IF seed.class_assignment_batch_id IS NULL THEN
   IF seed.assignment_kind IS DISTINCT FROM 'CLASS' THEN RETURN NEXT seed; END IF;
   RETURN;
 END IF;
 SELECT * INTO batch FROM public.class_task_assignment_batches b WHERE b.organization_id=o AND b.education_level=l
   AND b.id=seed.class_assignment_batch_id AND b.teacher_id=seed.teacher_id AND b.subject_id=seed.subject_id;
 IF NOT FOUND THEN RETURN; END IF;
 SELECT w.response->'tasks' INTO stored FROM public.class_task_assignment_requests w
   WHERE w.organization_id=o AND w.education_level=l AND w.idempotency_key=batch.idempotency_key;
 IF jsonb_typeof(stored) IS DISTINCT FROM 'array' THEN RETURN; END IF;
 SELECT array_agg(v->>'id' ORDER BY v->>'id') INTO stored_ids FROM jsonb_array_elements(stored) v;
 SELECT array_agg(t.id ORDER BY t.id) INTO ids FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.class_assignment_batch_id=batch.id AND NOT t.is_deleted;
 IF ids IS NULL OR cardinality(ids) NOT BETWEEN 1 AND 200 OR ids IS DISTINCT FROM stored_ids OR NOT p_task=ANY(ids) THEN RETURN; END IF;
 IF l='MIDDLE_SCHOOL' AND seed.task_type='TOPIC_TARGET' AND EXISTS (
    SELECT 1 FROM public.tasks t LEFT JOIN public.students s ON s.id=t.student_id
     AND s.organization_id=o AND s.education_level=l AND s.is_active
    WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids)
      AND s.class_id IS DISTINCT FROM batch.class_id
 ) THEN
   -- Reject mixed batches and incomplete request history. Never widen teacher visibility.
   IF EXISTS (SELECT FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids)
     AND (t.teacher_id IS DISTINCT FROM batch.teacher_id OR t.subject_id IS DISTINCT FROM batch.subject_id
       OR t.assignment_kind IS DISTINCT FROM 'CLASS' OR t.task_type IS DISTINCT FROM 'TOPIC_TARGET'
       OR t.resource_id IS DISTINCT FROM seed.resource_id OR t.resource_topic_id IS DISTINCT FROM seed.resource_topic_id
       OR EXISTS (SELECT FROM education_private.homework_package_items i WHERE i.organization_id=o AND i.education_level=l AND i.task_id=t.id)
       OR t.start_page IS DISTINCT FROM seed.start_page OR t.end_page IS DISTINCT FROM seed.end_page)) THEN RETURN; END IF;
   RETURN QUERY
     SELECT t.* FROM public.tasks t JOIN public.students s ON s.id=t.student_id
       AND s.organization_id=o AND s.education_level=l AND s.is_active AND s.class_id=batch.class_id
     WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids)
       AND EXISTS (SELECT FROM education_private.portal_visible_homework(o,a,l) v WHERE v.task_id=t.id)
       AND t.status='PLANNED' AND NOT t.is_completed AND t.student_completed_at IS NULL
       AND t.teacher_verified_at IS NULL AND t.verification_status='PENDING' AND t.weekly_plan_id IS NULL
       AND NOT EXISTS (SELECT FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.task_id=t.id AND NOT r.is_deleted)
       AND NOT EXISTS (SELECT FROM public.student_test_progress r WHERE r.organization_id=o AND r.education_level=l AND r.task_id=t.id)
       AND NOT EXISTS (SELECT FROM public.class_task_prejoin_task_evaluations r WHERE r.organization_id=o AND r.task_id=t.id)
     ORDER BY t.id;
   RETURN;
 END IF;
 IF EXISTS (SELECT 1 FROM public.tasks t LEFT JOIN public.students s ON s.id=t.student_id AND s.organization_id=o AND s.education_level=l AND s.is_active
   WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids)
   AND (t.teacher_id<>batch.teacher_id OR t.subject_id<>batch.subject_id OR t.assignment_kind IS DISTINCT FROM 'CLASS'
     OR s.class_id IS DISTINCT FROM batch.class_id
     OR NOT EXISTS (SELECT 1 FROM education_private.portal_visible_homework(o,a,l) v WHERE v.task_id=t.id))) THEN RETURN; END IF;
 -- Only homogeneous class topic/test groups may use partial deletion.
 IF seed.task_type IN ('TEST_TARGET','TOPIC_TARGET') AND NOT EXISTS (
   SELECT FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids)
   AND (t.task_type IS DISTINCT FROM seed.task_type OR t.resource_id IS DISTINCT FROM seed.resource_id
     OR t.resource_topic_id IS DISTINCT FROM seed.resource_topic_id
     OR t.verification_note='SELF_REPORTED_TEST_HOMEWORK'
     OR EXISTS (SELECT FROM education_private.homework_package_items i WHERE i.organization_id=o AND i.education_level=l AND i.task_id=t.id))
 ) THEN
   RETURN QUERY SELECT t.* FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids)
       AND t.status='PLANNED' AND NOT t.is_completed AND t.student_completed_at IS NULL
       AND t.teacher_verified_at IS NULL AND t.verification_status='PENDING' AND t.weekly_plan_id IS NULL
       AND NOT EXISTS (SELECT FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.task_id=t.id AND NOT r.is_deleted)
       AND NOT EXISTS (SELECT FROM public.student_test_progress r WHERE r.organization_id=o AND r.education_level=l AND r.task_id=t.id)
       AND NOT EXISTS (SELECT FROM public.class_task_prejoin_task_evaluations r WHERE r.organization_id=o AND r.task_id=t.id)
     ORDER BY t.id;
   IF FOUND THEN RETURN; END IF;
 END IF;
 RETURN QUERY SELECT t.* FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids) ORDER BY t.id;
END
$function$;
