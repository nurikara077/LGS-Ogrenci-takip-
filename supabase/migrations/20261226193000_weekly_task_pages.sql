-- 122. Read-only week slices. Keep the original home snapshot and summary unchanged.
CREATE FUNCTION education_private.student_weekly_page(o text, a text, l public.education_level, p_start date, p_page integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE s public.students:=education_private.student_portal_identity(o,a,l);
 result jsonb;
BEGIN
 IF l IS NULL OR p_start IS NULL OR extract(isodow FROM p_start)<>1 OR p_start<'2000-01-01' OR p_start>'2100-01-01'
    OR p_page IS NULL OR p_page<0 THEN RAISE EXCEPTION 'Invalid week' USING ERRCODE='22023'; END IF;
 WITH tasks AS MATERIALIZED(
    SELECT t.* FROM education_private.student_portal_tasks(o,l,s.id) t
    WHERE t.task_date<=p_start+6 AND (
      t.task_date>=p_start
      OR (t.start_page>0 AND t.end_page>0 AND t.due_date>=p_start
          AND (t.control_date IS NULL OR t.control_date<t.task_date OR t.control_date>=p_start))
      OR t.control_date BETWEEN p_start AND p_start+6
    )),
 page AS (SELECT * FROM tasks ORDER BY task_date,id LIMIT 500 OFFSET 500::bigint*p_page),
 books AS MATERIALIZED(SELECT * FROM education_private.student_portal_books(o,l,s.id))
 SELECT jsonb_build_object('educationLevel',l,'studentId',s.id,'userId',a,'weekStart',p_start,'page',p_page,
 'taskCount',(SELECT count(*) FROM tasks),
 'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'subjectName',sub.name,'resourceName',b.name,
 'kind',t.task_type,'taskDate',t.task_date,'controlDate',t.control_date,'dueDate',coalesce(t.due_date,t.task_date),'status',t.status,'verificationStatus',t.verification_status,
 'completed',t.is_completed,'startPage',t.start_page,'endPage',t.end_page,'targetQuestions',t.target_question_count,'targetMinutes',t.target_duration_minutes,

 'remainingPages', CASE WHEN l='HIGH_SCHOOL' AND t.task_type='PAGE_TARGET'
   AND t.start_page>0 AND t.end_page>=t.start_page AND t.verification_status IS DISTINCT FROM 'REJECTED'
 THEN (SELECT coalesce(jsonb_agg(jsonb_build_array(lower(gap),upper(gap)-1) ORDER BY lower(gap)),'[]'::jsonb)
       FROM unnest(int8multirange(int8range(t.start_page::bigint,t.end_page::bigint+1)) -
         coalesce((SELECT range_agg(int8range(sr.start_page::bigint,sr.end_page::bigint+1))
           FROM public.study_records sr
           WHERE sr.organization_id=o AND sr.education_level=l AND sr.student_id=s.id
             AND sr.task_id=t.id AND NOT sr.is_deleted AND sr.start_page>0 AND sr.end_page>=sr.start_page),
           '{}'::int8multirange)) AS gaps(gap)) END,
 'canSubmit',t.verification_status<>'VERIFIED' AND t.task_type IN ('FREE_TASK','QUESTION_TARGET','DURATION_TARGET','PAGE_TARGET','TEST_TARGET')
 AND (t.resource_id IS NULL OR EXISTS(SELECT 1 FROM books rb WHERE rb.id=t.resource_id AND rb.subject_id=t.subject_id AND (t.start_page IS NULL OR t.start_page>=rb.start_page) AND (t.end_page IS NULL OR t.end_page<=rb.end_page)))
 AND NOT EXISTS(SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id=o AND e.task_id=t.id),
 'tests',coalesce((SELECT jsonb_agg(jsonb_build_object('id',tt.id,'label',coalesce(tt.snapshot->>'testNumber',tt.sort_order::text),'questions',tt.question_count,
 'revision',coalesce(p.revision,0),'submitted',p.task_test_id IS NOT NULL AND p.withdrawn_at IS NULL,'correct',p.correct_count,'incorrect',p.incorrect_count,'blank',p.blank_count) ORDER BY tt.sort_order)
 FROM public.task_tests tt LEFT JOIN public.student_test_progress p ON p.organization_id=o AND p.education_level=l AND p.student_id=s.id AND p.task_test_id=tt.id
 WHERE tt.organization_id=o AND tt.education_level=l AND tt.student_id=s.id AND tt.task_id=t.id AND tt.origin='ASSIGNED' AND tt.inactive_at IS NULL),'[]'::jsonb))
 ORDER BY t.task_date,t.id) FROM page t JOIN public.subjects sub ON sub.id=t.subject_id AND sub.organization_id=o AND sub.education_level=l
 LEFT JOIN public.resources b ON b.id=t.resource_id AND b.organization_id=o AND b.education_level=l),'[]'::jsonb)) INTO result;
 RETURN result;
END $fn$;

CREATE FUNCTION education_private.teacher_weekly_page(o text, a text, l public.education_level, p_student text, p_start date, p_page integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
 IF l IS NULL OR NOT (l=ANY(education_private.teacher_assignment_levels(o,a))) OR NOT EXISTS(
  SELECT 1 FROM education_private.portal_learning_students(o,a,l) s WHERE s.id=p_student) THEN RAISE EXCEPTION 'Student outside scope' USING ERRCODE='42501'; END IF;
 IF p_page IS NULL OR p_page<0 OR p_start IS NULL OR extract(isodow FROM p_start)<>1 OR p_start<'2000-01-01' OR p_start>'2100-01-01' THEN RAISE EXCEPTION 'Invalid week' USING ERRCODE='22023'; END IF;
 WITH v AS MATERIALIZED(
    SELECT h.*, t.control_date
    FROM education_private.portal_visible_homework(o,a,l) h
    JOIN public.tasks t ON t.id=h.task_id AND t.organization_id=o
      AND t.education_level=l AND t.student_id=h.student_id
    WHERE h.student_id=p_student AND h.task_date<=p_start+6 AND (
      h.task_date>=p_start
      OR (h.start_page>0 AND h.end_page>0 AND h.due_date>=p_start
          AND (t.control_date IS NULL OR t.control_date<h.task_date OR t.control_date>=p_start))
      OR t.control_date BETWEEN p_start AND p_start+6
    )),
 page AS (SELECT * FROM v ORDER BY task_date,task_id LIMIT 500 OFFSET 500::bigint*p_page)
 SELECT jsonb_build_object('educationLevel',l,'studentId',p_student,'page',p_page,'weekStart',p_start,'weekEnd',p_start+6,'taskCount',(SELECT count(*) FROM v),
   'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',task_id,'studentId',student_id,'studentName',student_name,'subjectName',subject_name,
    'resourceName',resource_name,'title',title,'taskType',task_type,'taskDate',task_date,'dueDate',due_date,'controlDate',control_date,'status',status,
    'verificationStatus',verification_status,'isCompleted',is_completed,'canApprove',can_approve,'targetQuestions',target_questions,'targetMinutes',target_minutes,'startPage',start_page,'endPage',end_page)
     ORDER BY task_date,task_id) FROM page),'[]'::jsonb)) INTO result;
 RETURN result;
END
$function$;

CREATE FUNCTION public.education_student_weekly_page(o text,a text,l public.education_level,p_start date,p_page integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $fn$
 SELECT education_private.student_weekly_page(o,a,l,p_start,p_page)
$fn$;
REVOKE ALL ON FUNCTION education_private.student_weekly_page(text,text,public.education_level,date,integer), public.education_student_weekly_page(text,text,public.education_level,date,integer) FROM PUBLIC, anon, authenticated, lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.student_weekly_page(text,text,public.education_level,date,integer), public.education_student_weekly_page(text,text,public.education_level,date,integer) TO service_role;

CREATE FUNCTION public.education_teacher_weekly_page(o text,a text,l public.education_level,p_student text,p_start date,p_page integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $fn$
 SELECT education_private.teacher_weekly_page(o,a,l,p_student,p_start,p_page)
$fn$;
REVOKE ALL ON FUNCTION education_private.teacher_weekly_page(text,text,public.education_level,text,date,integer), public.education_teacher_weekly_page(text,text,public.education_level,text,date,integer) FROM PUBLIC, anon, authenticated, lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_weekly_page(text,text,public.education_level,text,date,integer), public.education_teacher_weekly_page(text,text,public.education_level,text,date,integer) TO service_role;
