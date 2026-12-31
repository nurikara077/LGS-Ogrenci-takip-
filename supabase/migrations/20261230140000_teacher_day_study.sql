-- 180: read-only, reuse report scope for one student and one school calendar day.
CREATE FUNCTION education_private.teacher_day_study(o text,a text,l public.education_level,p_student text,p_day date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE result jsonb;
BEGIN
 IF p_day IS NULL OR p_day<date '2000-01-03' OR p_day>date '2100-01-01' THEN
   RAISE EXCEPTION 'Invalid day' USING ERRCODE='22023';
 END IF;
 IF l IS NULL OR NOT coalesce(l=ANY(education_private.teacher_assignment_levels(o,a)),false)
   OR NOT EXISTS (SELECT FROM education_private.portal_learning_students(o,a,l) s WHERE s.id=p_student) THEN
   RAISE EXCEPTION 'Student outside scope' USING ERRCODE='42501';
 END IF;
 WITH visible AS MATERIALIZED (
   SELECT r.id,r.studied_on,r.subject_name,r.resource_name,r.questions,r.start_page,r.end_page,
    sr.duration_minutes,v.task_id,v.title
   FROM education_private.portal_learning_study(o,a,l,p_day,p_day) r
   JOIN public.study_records sr ON sr.id=r.id AND sr.student_id=p_student AND sr.organization_id=o
     AND sr.education_level=l AND NOT sr.is_deleted AND sr.studied_on=p_day
   LEFT JOIN education_private.portal_visible_homework(o,a,l) v ON v.student_id=p_student AND v.task_id=sr.task_id
   WHERE r.student_id=p_student AND r.studied_on=p_day AND (sr.task_id IS NULL OR v.task_id IS NOT NULL)
 ), page AS (SELECT * FROM visible ORDER BY id LIMIT 300)
 SELECT jsonb_build_object('educationLevel',l,'studentId',p_student,'date',p_day,
   'studyCount',(SELECT count(*) FROM visible),
   'records',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'date',studied_on,
    'subjectName',subject_name,'resourceName',resource_name,'questions',questions,'minutes',duration_minutes,
    'startPage',start_page,'endPage',end_page,'taskId',task_id,'taskTitle',title) ORDER BY id) FROM page),'[]'::jsonb))
 INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION education_private.teacher_day_study(text,text,public.education_level,text,date) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_day_study(text,text,public.education_level,text,date) TO service_role;
CREATE FUNCTION public.education_teacher_day_study(o text,a text,l public.education_level,p_student text,p_day date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_day_study(o,a,l,p_student,p_day) $$;
REVOKE ALL ON FUNCTION public.education_teacher_day_study(text,text,public.education_level,text,date) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION public.education_teacher_day_study(text,text,public.education_level,text,date) TO service_role;
