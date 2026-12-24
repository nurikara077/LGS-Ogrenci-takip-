-- 082. Preserve the existing snapshot and its 500-row detail cap.
CREATE FUNCTION education_private.student_progress_snapshot(o text, a text, p_level public.education_level)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  snap jsonb := public.education_student_portal_snapshot(o,a,p_level);
  student text := snap->>'studentId';
  lvl public.education_level := (snap->>'educationLevel')::public.education_level;
  today date := (snap->>'today')::date;
  monday date := today - (extract(isodow FROM today)::integer - 1);
  progress jsonb;
BEGIN
  -- The existing snapshot validates the account, level and unique student profile.
  IF student IS NULL OR snap->>'userId' IS DISTINCT FROM a OR today IS NULL THEN
    RAISE EXCEPTION 'Student scope unavailable' USING ERRCODE='42501';
  END IF;
  WITH assigned AS (
    SELECT t.task_date AS started, coalesce(t.due_date,t.task_date) AS due,
      CASE WHEN t.control_date>=t.task_date THEN t.control_date END AS review,
      CASE WHEN t.start_page>0 AND t.end_page>0 THEN abs(t.end_page::bigint-t.start_page)+1 END AS pages,
      t.verification_status AS verification, t.is_completed AS submitted, t.status
    FROM education_private.student_portal_tasks(o,lvl,student) t
    WHERE t.task_date<=today
  ), scheduled AS (
    SELECT *, CASE WHEN review>due THEN due+1 ELSE coalesce(review,due) END AS stop_day,
      CASE WHEN verification='VERIFIED' THEN 'approved'
        WHEN verification IS DISTINCT FROM 'REJECTED' AND (submitted OR status IN ('COMPLETED','LATE_COMPLETED')) THEN 'review'
        WHEN due<today THEN 'overdue' ELSE 'open' END AS bucket
    FROM assigned
  ), classified AS (
    -- Match weeklyPlan: allocate at least three pages a day. A review alone is not work.
    SELECT bucket, CASE WHEN pages IS NULL THEN started>=monday
      WHEN stop_day<started THEN false
      ELSE started>=monday OR pages>(monday-started)::bigint *
        greatest(3,ceil(pages::numeric/greatest(1,stop_day-started))) END AS in_week
    FROM scheduled
  ), counts AS (
    SELECT period, jsonb_build_object('total',count(bucket),
      'approved',count(*) FILTER (WHERE bucket='approved'),
      'review',count(*) FILTER (WHERE bucket='review'),
      'overdue',count(*) FILTER (WHERE bucket='overdue'),
      'open',count(*) FILTER (WHERE bucket='open')) AS summary
    FROM (VALUES ('weekly'),('overall')) periods(period)
    LEFT JOIN classified ON period='overall' OR in_week GROUP BY period
  )
  SELECT jsonb_object_agg(period,summary) INTO progress FROM counts;
  RETURN snap || jsonb_build_object('progress',progress);
END $$;

CREATE FUNCTION public.education_student_progress_snapshot(o text, a text, p_level public.education_level)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT education_private.student_progress_snapshot(o,a,p_level)
$$;
REVOKE ALL ON FUNCTION education_private.student_progress_snapshot(text,text,public.education_level),
  public.education_student_progress_snapshot(text,text,public.education_level)
  FROM PUBLIC, anon, authenticated, lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.student_progress_snapshot(text,text,public.education_level),
  public.education_student_progress_snapshot(text,text,public.education_level) TO service_role;
