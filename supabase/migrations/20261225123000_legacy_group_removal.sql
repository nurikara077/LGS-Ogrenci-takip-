-- 110: Only untouched legacy topic tasks in the current class and teacher scope.
DO $guard$
BEGIN
 IF (SELECT regexp_replace(prosrc,'[[:space:]]','','g') FROM pg_proc WHERE oid='education_private.portal_homework_manage_group(text,text,public.education_level,text)'::regprocedure)
 IS DISTINCT FROM $expected$DECLAREseedpublic.tasks;storedjsonb;batchpublic.class_task_assignment_batches;idstext[];stored_idstext[];BEGINSELECTt.*INTOseedFROMpublic.taskstJOINeducation_private.portal_visible_homework(o,a,l)vONv.task_id=t.idWHEREt.organization_id=oANDt.education_level=lANDt.id=p_task;IFNOTFOUNDTHENRETURN;ENDIF;IFEXISTS(SELECT1FROMeducation_private.homework_package_itemsiWHEREi.organization_id=oANDi.education_level=lANDi.task_id=p_task)THENRETURN;ENDIF;IFseed.class_assignment_batch_idISNULLTHENIFseed.assignment_kindISDISTINCTFROM'CLASS'THENRETURNNEXTseed;ENDIF;RETURN;ENDIF;SELECT*INTObatchFROMpublic.class_task_assignment_batchesbWHEREb.organization_id=oANDb.education_level=lANDb.id=seed.class_assignment_batch_idANDb.teacher_id=seed.teacher_idANDb.subject_id=seed.subject_id;IFNOTFOUNDTHENRETURN;ENDIF;SELECTw.response->'tasks'INTOstoredFROMpublic.class_task_assignment_requestswWHEREw.organization_id=oANDw.education_level=lANDw.idempotency_key=batch.idempotency_key;IFjsonb_typeof(stored)ISDISTINCTFROM'array'THENRETURN;ENDIF;SELECTarray_agg(v->>'id'ORDERBYv->>'id')INTOstored_idsFROMjsonb_array_elements(stored)v;SELECTarray_agg(t.idORDERBYt.id)INTOidsFROMpublic.taskstWHEREt.organization_id=oANDt.education_level=lANDt.class_assignment_batch_id=batch.idANDNOTt.is_deleted;IFidsISNULLORcardinality(ids)NOTBETWEEN1AND200ORidsISDISTINCTFROMstored_idsORNOTp_task=ANY(ids)THENRETURN;ENDIF;IFEXISTS(SELECT1FROMpublic.taskstLEFTJOINpublic.studentssONs.id=t.student_idANDs.organization_id=oANDs.education_level=lANDs.is_activeWHEREt.organization_id=oANDt.education_level=lANDt.id=ANY(ids)AND(t.teacher_id<>batch.teacher_idORt.subject_id<>batch.subject_idORt.assignment_kindISDISTINCTFROM'CLASS'ORs.class_idISDISTINCTFROMbatch.class_idORNOTEXISTS(SELECT1FROMeducation_private.portal_visible_homework(o,a,l)vWHEREv.task_id=t.id)))THENRETURN;ENDIF;RETURNQUERYSELECTt.*FROMpublic.taskstWHEREt.organization_id=oANDt.education_level=lANDt.id=ANY(ids)ORDERBYt.id;END$expected$ THEN RAISE EXCEPTION 'Unexpected group resolver'; END IF;
END $guard$;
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
 RETURN QUERY SELECT t.* FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids) ORDER BY t.id;
END
$function$;
