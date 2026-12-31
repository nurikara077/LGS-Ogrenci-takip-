-- 172: preserve the existing student identity checks, detail limits and function grants.
-- Only enrich already-visible rows. Never forward internal verification markers.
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
  RETURN snap || jsonb_build_object('progress',progress);
END $$;

CREATE OR REPLACE FUNCTION education_private.student_weekly_page(o text, a text, l public.education_level, p_start date, p_page integer)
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
 'rejectionReason',CASE WHEN t.verification_status='REJECTED'
    AND NOT starts_with(btrim(t.verification_note),'DIRECT_074:')
    AND btrim(t.verification_note) NOT IN ('SELF_REPORTED_TEST_HOMEWORK','Öğretmen geçmiş çalışmayı onayladı.')
    THEN nullif(btrim(t.verification_note),'') END,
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
