-- 193. Keep existing weekly task scope and pagination. Aggregate on the first response only.
CREATE FUNCTION education_private.teacher_week_actuals(o text,a text,l public.education_level,p_student text,p_start date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE result jsonb; days jsonb; today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
 result:=education_private.teacher_weekly_preview(o,a,l,p_student,p_start);
 IF result->>'studentId' IS DISTINCT FROM p_student OR p_student IS NULL THEN
   RAISE EXCEPTION 'Student outside scope' USING ERRCODE='42501';
 END IF;
 WITH visible AS (
   SELECT DISTINCT s.id,s.studied_on,s.questions,r.duration_minutes
   FROM education_private.portal_learning_study(o,a,l,p_start,least(today,p_start+6)) s
   JOIN public.study_records r ON r.id=s.id AND r.organization_id=o AND r.education_level=l
     AND r.student_id=p_student AND NOT r.is_deleted
   WHERE s.student_id=p_student AND s.studied_on BETWEEN p_start AND least(today,p_start+6)
 ), totals AS (
   SELECT studied_on,count(*) AS records,sum(questions) AS questions,sum(duration_minutes) AS minutes,
     count(*) FILTER(WHERE duration_minutes IS NULL) AS missing
   FROM visible GROUP BY studied_on
 )
 SELECT jsonb_agg(jsonb_build_object('date',p_start+i,'questions',coalesce(t.questions,0),
    'minutes',coalesce(t.minutes,0),'studyCount',coalesce(t.records,0),'missingMinutes',coalesce(t.missing,0))
    ORDER BY i) INTO days
 FROM generate_series(0,6) i LEFT JOIN totals t ON t.studied_on=p_start+i;
 RETURN result || jsonb_build_object('dailyStudy',days);
END $$;
REVOKE ALL ON FUNCTION education_private.teacher_week_actuals(text,text,public.education_level,text,date) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_week_actuals(text,text,public.education_level,text,date) TO service_role;
CREATE OR REPLACE FUNCTION public.education_teacher_weekly_preview(o text,a text,l public.education_level,p_student text,p_start date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_week_actuals(o,a,l,p_student,p_start) $$;
