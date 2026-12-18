-- Staging only. Weekly view is a calendar of the same homework records; reporting is read-only.
CREATE OR REPLACE FUNCTION education_private.portal_learning_students(o text,a text,l public.education_level)
RETURNS TABLE(id text,name text,class_id text,class_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 WITH profiles AS (SELECT id FROM public.teachers WHERE organization_id=o AND user_id=a AND education_level=l AND is_active),
 assigned_classes AS (SELECT DISTINCT r.class_id FROM public.teacher_class_relations r JOIN profiles t ON t.id=r.teacher_id
  JOIN public.subjects sub ON sub.id=r.subject_id AND sub.organization_id=o AND sub.education_level=l AND sub.is_active
  WHERE r.organization_id=o AND r.education_level=l AND r.is_active),
 direct_students AS (SELECT DISTINCT r.student_id FROM public.teacher_student_relations r JOIN profiles t ON t.id=r.teacher_id
  WHERE r.organization_id=o AND r.education_level=l AND r.is_active AND r.relation_type IN ('PRIVATE_TUTOR','INSTITUTIONAL'))
 SELECT s.id,u.display_name,c.id,c.name FROM public.students s
 JOIN public.users u ON u.id=s.user_id AND u.organization_id=o AND u.role='STUDENT' AND u.is_active
 JOIN public.users actor ON actor.id=a AND actor.organization_id=o AND actor.role='TEACHER' AND actor.is_active
 LEFT JOIN public.classes c ON c.id=s.class_id AND c.organization_id=o AND c.education_level=l AND c.is_active
   AND ((l='MIDDLE_SCHOOL' AND c.grade_level BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND c.grade_level BETWEEN 9 AND 12))
 WHERE s.organization_id=o AND s.education_level=l AND s.is_active AND (s.class_id IS NULL OR c.id IS NOT NULL)
  AND (EXISTS(SELECT 1 FROM assigned_classes x WHERE x.class_id=c.id) OR EXISTS(SELECT 1 FROM direct_students x WHERE x.student_id=s.id))
$$;
CREATE OR REPLACE FUNCTION education_private.portal_learning_study(o text,a text,l public.education_level,p_start date,p_end date)
RETURNS TABLE(id text,student_id text,studied_on date,subject_name text,resource_name text,questions integer,minutes integer,start_page integer,end_page integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 WITH targets AS MATERIALIZED (SELECT * FROM education_private.portal_homework_targets(o,a,l)),
 visible AS MATERIALIZED (SELECT * FROM education_private.portal_visible_homework(o,a,l)),
 grants AS MATERIALIZED (SELECT * FROM education_private.portal_resource_students(o,a,l))
 SELECT r.id,r.student_id,r.studied_on,coalesce(sub.name,v.subject_name),b.name,r.actual_question_count,coalesce(r.duration_minutes,0),r.start_page,r.end_page
 FROM public.study_records r
 JOIN education_private.portal_learning_students(o,a,l) s ON s.id=r.student_id
 LEFT JOIN public.resources b ON b.id=r.resource_id AND b.organization_id=o AND b.education_level=l
 LEFT JOIN public.subjects sub ON sub.id=coalesce(r.subject_id,b.subject_id) AND sub.organization_id=o AND sub.education_level=l
 LEFT JOIN visible v ON v.task_id=r.task_id AND v.student_id=r.student_id
 WHERE r.organization_id=o AND r.education_level=l AND NOT r.is_deleted AND r.studied_on BETWEEN p_start AND p_end
 AND ((r.task_id IS NOT NULL AND v.task_id IS NOT NULL AND (r.resource_id IS NULL OR EXISTS(SELECT 1 FROM grants g WHERE g.student_id=r.student_id AND g.resource_id=r.resource_id)))
  OR (r.task_id IS NULL AND ((r.resource_id IS NOT NULL AND EXISTS(SELECT 1 FROM grants g WHERE g.student_id=r.student_id AND g.resource_id=r.resource_id))
     OR (r.resource_id IS NULL AND EXISTS(SELECT 1 FROM targets x WHERE x.student_id=r.student_id AND x.subject_id=r.subject_id)))))
$$;
CREATE OR REPLACE FUNCTION education_private.teacher_weekly_preview(o text,a text,l public.education_level,p_student text,p_start date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE result jsonb;
BEGIN
 IF l IS NULL OR NOT (l=ANY(education_private.teacher_assignment_levels(o,a))) OR NOT EXISTS(
  SELECT 1 FROM education_private.portal_learning_students(o,a,l) s WHERE s.id=p_student) THEN RAISE EXCEPTION 'Student outside scope' USING ERRCODE='42501'; END IF;
 IF p_start IS NULL OR extract(isodow FROM p_start)<>1 OR p_start<'2000-01-01' OR p_start>'2100-01-01' THEN RAISE EXCEPTION 'Invalid week' USING ERRCODE='22023'; END IF;
 WITH v AS MATERIALIZED(SELECT * FROM education_private.portal_visible_homework(o,a,l) WHERE student_id=p_student AND task_date BETWEEN p_start AND p_start+6),
 page AS (SELECT * FROM v ORDER BY task_date,task_id LIMIT 500)
 SELECT jsonb_build_object('educationLevel',l,'studentId',p_student,'weekStart',p_start,'weekEnd',p_start+6,'taskCount',(SELECT count(*) FROM v),
   'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',task_id,'studentId',student_id,'studentName',student_name,'subjectName',subject_name,
    'resourceName',resource_name,'title',title,'taskType',task_type,'taskDate',task_date,'dueDate',due_date,'status',status,
    'verificationStatus',verification_status,'isCompleted',is_completed,'canApprove',can_approve,'targetQuestions',target_questions,'targetMinutes',target_minutes,'startPage',start_page,'endPage',end_page)
     ORDER BY task_date,task_id) FROM page),'[]'::jsonb)) INTO result;
 RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION education_private.teacher_reports_preview(o text,a text,l public.education_level,p_period text,p_class text,p_student text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date; day_start date; day_end date; result jsonb;
BEGIN
 IF l IS NULL OR NOT(l=ANY(education_private.teacher_assignment_levels(o,a))) THEN RAISE EXCEPTION 'Education access required' USING ERRCODE='42501'; END IF;
 IF p_period='DAILY' THEN day_start:=today;day_end:=today;
 ELSIF p_period='WEEKLY' THEN day_start:=date_trunc('week',today)::date;day_end:=day_start+6;
 ELSIF p_period='MONTHLY' THEN day_start:=date_trunc('month',today)::date;day_end:=(day_start+interval '1 month' - interval '1 day')::date;
 ELSE RAISE EXCEPTION 'Invalid period' USING ERRCODE='22023'; END IF;
 IF p_class IS NOT NULL AND NOT EXISTS(SELECT 1 FROM education_private.portal_learning_students(o,a,l) s WHERE s.class_id=p_class) THEN RAISE EXCEPTION 'Class outside scope' USING ERRCODE='42501'; END IF;
 IF p_student IS NOT NULL AND NOT EXISTS(SELECT 1 FROM education_private.portal_learning_students(o,a,l) s WHERE s.id=p_student AND (p_class IS NULL OR s.class_id=p_class)) THEN RAISE EXCEPTION 'Student outside scope' USING ERRCODE='42501'; END IF;
 WITH all_students AS MATERIALIZED(SELECT * FROM education_private.portal_learning_students(o,a,l)),
 roster AS MATERIALIZED(SELECT * FROM all_students s WHERE (p_class IS NULL OR s.class_id=p_class) AND (p_student IS NULL OR s.id=p_student)),
 v AS MATERIALIZED(SELECT t.* FROM education_private.portal_visible_homework(o,a,l) t JOIN roster s ON s.id=t.student_id),
 task_stats AS (
 SELECT student_id,
 count(*) FILTER(WHERE task_date BETWEEN day_start AND day_end) AS task_count,
 count(*) FILTER(WHERE task_date BETWEEN day_start AND day_end AND is_completed) AS completed,
 count(*) FILTER(WHERE NOT is_completed AND verification_status<>'VERIFIED' AND due_date<today) AS overdue,
 coalesce(sum(target_questions) FILTER(WHERE task_date BETWEEN day_start AND day_end),0) AS target_questions,
 coalesce(sum(target_minutes) FILTER(WHERE task_date BETWEEN day_start AND day_end),0) AS target_minutes
 FROM v GROUP BY student_id),
 study AS MATERIALIZED(SELECT r.* FROM education_private.portal_learning_study(o,a,l,day_start,day_end) r JOIN roster s ON s.id=r.student_id),
 study_stats AS (SELECT student_id,count(*) AS study_count,coalesce(sum(questions),0) AS questions,coalesce(sum(minutes),0) AS minutes FROM study GROUP BY student_id),
 rows AS MATERIALIZED(SELECT s.*,coalesce(t.task_count,0) AS tasks,coalesce(t.completed,0) AS completed,coalesce(t.overdue,0) AS overdue,
   coalesce(t.target_questions,0) AS target_questions,coalesce(t.target_minutes,0) AS target_minutes,
   coalesce(r.study_count,0) AS study_count,coalesce(r.questions,0) AS questions,coalesce(r.minutes,0) AS minutes
   FROM roster s LEFT JOIN task_stats t ON t.student_id=s.id LEFT JOIN study_stats r ON r.student_id=s.id),
 page AS (SELECT * FROM rows ORDER BY name,id LIMIT 500),
 classes AS (SELECT DISTINCT class_id,class_name FROM all_students WHERE class_id IS NOT NULL ORDER BY class_name,class_id LIMIT 500),
 study_page AS (SELECT * FROM study WHERE p_student IS NOT NULL ORDER BY studied_on DESC,id LIMIT 300),
 overdue_page AS (SELECT * FROM v WHERE p_student IS NOT NULL AND NOT is_completed AND verification_status<>'VERIFIED' AND due_date<today ORDER BY due_date,task_id LIMIT 300)
 SELECT jsonb_build_object('educationLevel',l,'period',p_period,'classId',p_class,'studentId',p_student,'startDate',day_start,'endDate',day_end,'studentCount',(SELECT count(*) FROM rows),
 'classes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',class_id,'name',class_name) ORDER BY class_name,class_id) FROM classes),'[]'::jsonb),
 'totals',(SELECT jsonb_build_object('tasks',coalesce(sum(tasks),0),'completed',coalesce(sum(completed),0),'overdue',coalesce(sum(overdue),0),
   'targetQuestions',coalesce(sum(target_questions),0),'targetMinutes',coalesce(sum(target_minutes),0),'studyCount',coalesce(sum(study_count),0),'questions',coalesce(sum(questions),0),'minutes',coalesce(sum(minutes),0)) FROM rows),
 'students',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'classId',class_id,'className',class_name,'tasks',tasks,'completed',completed,'overdue',overdue,
   'targetQuestions',target_questions,'targetMinutes',target_minutes,'studyCount',study_count,'questions',questions,'minutes',minutes) ORDER BY name,id) FROM page),'[]'::jsonb),
 'studyRecords',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'date',studied_on,'subjectName',subject_name,'resourceName',resource_name,'questions',questions,'minutes',minutes,
   'startPage',start_page,'endPage',end_page) ORDER BY studied_on DESC,id) FROM study_page),'[]'::jsonb),
 'overdueTasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',task_id,'title',title,'subjectName',subject_name,'resourceName',resource_name,'dueDate',due_date) ORDER BY due_date,task_id) FROM overdue_page),'[]'::jsonb))
 INTO result;
 RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION public.education_teacher_weekly_preview(o text,a text,l public.education_level,p_student text,p_start date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_weekly_preview(o,a,l,p_student,p_start) $$;
CREATE OR REPLACE FUNCTION public.education_teacher_reports_preview(o text,a text,l public.education_level,p_period text,p_class text,p_student text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_reports_preview(o,a,l,p_period,p_class,p_student) $$;
REVOKE ALL ON FUNCTION education_private.portal_learning_students(text,text,public.education_level),education_private.portal_learning_study(text,text,public.education_level,date,date),
 education_private.teacher_weekly_preview(text,text,public.education_level,text,date),public.education_teacher_weekly_preview(text,text,public.education_level,text,date),
 education_private.teacher_reports_preview(text,text,public.education_level,text,text,text),public.education_teacher_reports_preview(text,text,public.education_level,text,text,text)
 FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_weekly_preview(text,text,public.education_level,text,date),public.education_teacher_weekly_preview(text,text,public.education_level,text,date),
 education_private.teacher_reports_preview(text,text,public.education_level,text,text,text),public.education_teacher_reports_preview(text,text,public.education_level,text,text,text) TO service_role;
