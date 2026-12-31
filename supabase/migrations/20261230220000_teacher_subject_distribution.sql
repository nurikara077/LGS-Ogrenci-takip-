-- 181. No new access to classmates, other teachers or individual study records.
CREATE FUNCTION education_private.teacher_subject_distribution(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
 today date := (now() AT TIME ZONE 'Europe/Istanbul')::date;
 monday date := date_trunc('week',today)::date;
 result jsonb;
BEGIN
 IF l IS NULL OR NOT coalesce(l=ANY(education_private.teacher_assignment_levels(o,a)),false)
   OR NOT EXISTS (SELECT FROM education_private.portal_learning_students(o,a,l) x WHERE x.id=p_student) THEN
   RAISE EXCEPTION 'Student outside scope' USING ERRCODE='42501';
 END IF;
 WITH owned AS MATERIALIZED (
   SELECT v.task_id,t.subject_id,v.subject_name,v.task_date,v.target_questions,v.resource_name
   FROM education_private.portal_visible_homework(o,a,l) v
   JOIN public.tasks t ON t.id=v.task_id AND t.student_id=p_student AND t.organization_id=o
     AND t.education_level=l AND NOT t.is_deleted
   JOIN public.teachers p ON p.id=t.teacher_id AND p.user_id=a AND p.is_active
     AND p.organization_id=o AND p.education_level=l
   WHERE v.student_id=p_student
 ), planned AS (
   SELECT subject_id,count(*) AS tasks,coalesce(sum(target_questions),0) AS target,
     array_agg(DISTINCT resource_name ORDER BY resource_name) FILTER(WHERE resource_name IS NOT NULL) AS books
   FROM owned WHERE task_date BETWEEN monday AND monday+6 GROUP BY subject_id
 ), actual AS (
   SELECT t.subject_id,count(*) AS studies,sum(r.questions) AS questions,
     sum(r.minutes) AS minutes,count(*) FILTER(WHERE sr.duration_minutes IS NULL) AS missing
   FROM education_private.portal_learning_study(o,a,l,monday,today) r
   JOIN public.study_records sr ON sr.id=r.id AND sr.organization_id=o AND sr.education_level=l
     AND sr.student_id=p_student AND sr.studied_on=r.studied_on AND NOT sr.is_deleted
   JOIN owned t ON t.task_id=sr.task_id AND (sr.subject_id IS NULL OR sr.subject_id=t.subject_id)
   WHERE r.student_id=p_student AND r.studied_on BETWEEN monday AND today
   GROUP BY t.subject_id
 ), allowed AS (
   SELECT subject_id,subject_name FROM education_private.portal_homework_targets(o,a,l) WHERE student_id=p_student
   UNION
   SELECT subject_id,subject_name FROM owned
 )
 SELECT jsonb_build_object('educationLevel',l,'studentId',p_student,'today',today,
  'subjects',coalesce(jsonb_agg(jsonb_build_object(
    'id',s.subject_id,'name',s.subject_name,'tasks',coalesce(p.tasks,0),'target',coalesce(p.target,0),
    'resources',coalesce(to_jsonb(p.books),'[]'::jsonb),'questions',coalesce(x.questions,0),
    'studyCount',coalesce(x.studies,0),'minutes',coalesce(x.minutes,0),'missingMinutes',coalesce(x.missing,0)
   ) ORDER BY s.subject_name,s.subject_id),'[]'::jsonb)) INTO result
 FROM allowed s LEFT JOIN planned p USING(subject_id) LEFT JOIN actual x USING(subject_id)
 WHERE p.tasks IS NOT NULL OR x.studies IS NOT NULL OR EXISTS (
   SELECT FROM education_private.portal_homework_targets(o,a,l) z WHERE z.student_id=p_student AND z.subject_id=s.subject_id
 );
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION education_private.teacher_subject_distribution(text,text,public.education_level,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_subject_distribution(text,text,public.education_level,text) TO service_role;
CREATE FUNCTION public.education_teacher_subject_distribution(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_subject_distribution(o,a,l,p_student) $$;
REVOKE ALL ON FUNCTION public.education_teacher_subject_distribution(text,text,public.education_level,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION public.education_teacher_subject_distribution(text,text,public.education_level,text) TO service_role;
