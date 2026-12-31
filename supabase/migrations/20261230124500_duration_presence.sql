-- 178: retain numeric minutes for older clients and expose missing values explicitly.
-- Requires the scoped snapshots from 172 and teacher_portal_learning.
CREATE OR REPLACE FUNCTION education_private.student_progress_snapshot(o text, a text, p_level public.education_level)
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
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(snap->'tasks') item
             WHERE item->>'verificationStatus'='REJECTED') THEN
    SELECT jsonb_set(snap,'{tasks}',jsonb_agg(
      CASE WHEN item->>'verificationStatus'='REJECTED'
        THEN item || jsonb_build_object('rejectionReason',CASE WHEN t.verification_status='REJECTED'
    AND NOT starts_with(btrim(t.verification_note),'DIRECT_074:')
    AND btrim(t.verification_note) NOT IN ('SELF_REPORTED_TEST_HOMEWORK','Öğretmen geçmiş çalışmayı onayladı.')
    THEN nullif(btrim(t.verification_note),'') END)
        ELSE item END ORDER BY position_no))
    INTO snap
    FROM jsonb_array_elements(snap->'tasks') WITH ORDINALITY AS rows_in(item,position_no)
    LEFT JOIN public.tasks t ON t.id=item->>'id' AND t.student_id=student
      AND t.education_level=lvl AND t.organization_id=o AND NOT t.is_deleted;
  END IF;
  -- Only annotate records already returned by the student's authenticated snapshot.
  IF jsonb_array_length(snap->'study')>0 THEN
    SELECT jsonb_set(snap,'{study}',jsonb_agg(
      item || jsonb_build_object('minutesMissing',r.duration_minutes IS NULL)
      ORDER BY pos)) INTO snap
    FROM jsonb_array_elements(snap->'study') WITH ORDINALITY AS records(item,pos)
    LEFT JOIN public.study_records r ON r.id=item->>'id' AND r.student_id=student
      AND r.organization_id=o AND r.education_level=lvl AND NOT r.is_deleted;
  END IF;
  RETURN snap || jsonb_build_object('progress',progress);
END $$;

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
 study AS MATERIALIZED(SELECT r.*, sr.duration_minutes IS NULL AS minutes_missing FROM education_private.portal_learning_study(o,a,l,day_start,day_end) r JOIN roster s ON s.id=r.student_id
   LEFT JOIN public.study_records sr ON sr.id=r.id AND sr.student_id=r.student_id
    AND sr.organization_id=o AND sr.education_level=l AND NOT sr.is_deleted),
 study_stats AS (SELECT student_id,count(*) FILTER (WHERE minutes_missing) AS missing_minutes,count(*) AS study_count,coalesce(sum(questions),0) AS questions,coalesce(sum(minutes),0) AS minutes FROM study GROUP BY student_id),
 rows AS MATERIALIZED(SELECT s.*,coalesce(t.task_count,0) AS tasks,coalesce(t.completed,0) AS completed,coalesce(t.overdue,0) AS overdue,
   coalesce(t.target_questions,0) AS target_questions,coalesce(t.target_minutes,0) AS target_minutes,
   coalesce(r.missing_minutes,0) AS missing_minutes,coalesce(r.study_count,0) AS study_count,coalesce(r.questions,0) AS questions,coalesce(r.minutes,0) AS minutes
   FROM roster s LEFT JOIN task_stats t ON t.student_id=s.id LEFT JOIN study_stats r ON r.student_id=s.id),
 page AS (SELECT * FROM rows ORDER BY name,id LIMIT 500),
 classes AS (SELECT DISTINCT class_id,class_name FROM all_students WHERE class_id IS NOT NULL ORDER BY class_name,class_id LIMIT 500),
 study_page AS (SELECT * FROM study WHERE p_student IS NOT NULL ORDER BY studied_on DESC,id LIMIT 300),
 overdue_page AS (SELECT * FROM v WHERE p_student IS NOT NULL AND NOT is_completed AND verification_status<>'VERIFIED' AND due_date<today ORDER BY due_date,task_id LIMIT 300)
 SELECT jsonb_build_object('educationLevel',l,'period',p_period,'classId',p_class,'studentId',p_student,'startDate',day_start,'endDate',day_end,'studentCount',(SELECT count(*) FROM rows),
 'classes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',class_id,'name',class_name) ORDER BY class_name,class_id) FROM classes),'[]'::jsonb),
 'durationToDate',CASE WHEN p_student IS NOT NULL AND p_period='WEEKLY' THEN jsonb_build_object(
    'today',today,
    'targetMinutes',(SELECT coalesce(sum(target_minutes),0) FROM v WHERE task_date BETWEEN day_start AND today),
    'minutes',(SELECT coalesce(sum(minutes),0) FROM study WHERE studied_on<=today),
    'studyCount',(SELECT count(*) FROM study WHERE studied_on<=today),
    'missingMinutes',(SELECT count(*) FROM study WHERE studied_on<=today AND minutes_missing)) END,
 'totals',(SELECT jsonb_build_object('tasks',coalesce(sum(tasks),0),'completed',coalesce(sum(completed),0),'overdue',coalesce(sum(overdue),0),
   'targetQuestions',coalesce(sum(target_questions),0),'targetMinutes',coalesce(sum(target_minutes),0),'studyCount',coalesce(sum(study_count),0),'questions',coalesce(sum(questions),0),'minutes',coalesce(sum(minutes),0),'missingMinutes',coalesce(sum(missing_minutes),0)) FROM rows),
 'students',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'classId',class_id,'className',class_name,'tasks',tasks,'completed',completed,'overdue',overdue,
   'targetQuestions',target_questions,'targetMinutes',target_minutes,'studyCount',study_count,'questions',questions,'minutes',minutes,'missingMinutes',missing_minutes) ORDER BY name,id) FROM page),'[]'::jsonb),
 'studyRecords',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'date',studied_on,'subjectName',subject_name,'resourceName',resource_name,'questions',questions,'minutes',minutes,'minutesMissing',minutes_missing,
   'startPage',start_page,'endPage',end_page) ORDER BY studied_on DESC,id) FROM study_page),'[]'::jsonb),
 'overdueTasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',task_id,'title',title,'subjectName',subject_name,'resourceName',resource_name,'dueDate',due_date) ORDER BY due_date,task_id) FROM overdue_page),'[]'::jsonb))
 INTO result;
 RETURN result;
END
$$;
