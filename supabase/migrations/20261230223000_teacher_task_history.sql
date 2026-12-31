-- 182. Restrict audit events to the authenticated teacher's currently visible tasks.
CREATE FUNCTION education_private.teacher_task_history(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE result jsonb;
BEGIN
 IF l IS NULL OR NOT coalesce(l=ANY(education_private.teacher_assignment_levels(o,a)),false)
   OR NOT EXISTS (SELECT FROM education_private.portal_learning_students(o,a,l) s WHERE s.id=p_student) THEN
   RAISE EXCEPTION 'Student outside scope' USING ERRCODE='42501';
 END IF;
 WITH events AS (
   SELECT h.id::text AS event_id,h.created_at,v.title,v.subject_name,v.task_date,
    CASE WHEN h.action='TASK_VERIFIED' AND h.payload->>'priorWork'='true' THEN 'PRIOR_WORK'
         WHEN h.action='TASK_VERIFIED' AND h.payload->>'direct'='true' THEN 'DIRECT_APPROVAL'
         ELSE h.action::text END AS event_type
   FROM education_private.portal_visible_homework(o,a,l) v
   JOIN public.audit_logs h ON h.organization_id=o AND h.entity_type='DAILY_TASK'
     AND h.entity_id::text=v.task_id AND h.user_id=a
   WHERE v.student_id=p_student AND h.created_at IS NOT NULL
     AND h.action IN ('TASK_VERIFIED','TASK_APPROVAL_REVOKED','TASK_REJECTED','TASK_UPDATED','TASK_REVISED','TASK_COPIED')
   ORDER BY h.created_at DESC,h.id::text DESC LIMIT 101
 )
 SELECT jsonb_build_object('studentId',p_student,'educationLevel',l,'more',(SELECT count(*)>100 FROM events),
  'events',coalesce((SELECT jsonb_agg(jsonb_build_object('id',event_id,'at',created_at,'action',event_type,
   'title',title,'subject',subject_name,'taskDate',task_date) ORDER BY created_at DESC,event_id DESC)
   FROM (SELECT * FROM events ORDER BY created_at DESC,event_id DESC LIMIT 100) page),'[]'::jsonb))
 INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION education_private.teacher_task_history(text,text,public.education_level,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_task_history(text,text,public.education_level,text) TO service_role;
CREATE FUNCTION public.education_teacher_task_history(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_task_history(o,a,l,p_student) $$;
REVOKE ALL ON FUNCTION public.education_teacher_task_history(text,text,public.education_level,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION public.education_teacher_task_history(text,text,public.education_level,text) TO service_role;
