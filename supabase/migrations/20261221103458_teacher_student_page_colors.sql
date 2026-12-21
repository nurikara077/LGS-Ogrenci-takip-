-- 035: Only replace the existing scoped reader. Leave all rows and grants intact.
DO $guard$
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM pg_proc
   WHERE oid = 'education_private.teacher_resource_preview(text,text,public.education_level,text)'::regprocedure
     AND md5(replace(prosrc, E'\r', '')) = '0b60ddf7e91b8c42b5a5fafaade67ac9'
 ) THEN
   RAISE EXCEPTION 'Unexpected teacher_resource_preview version';
 END IF;
END
$guard$;

CREATE OR REPLACE FUNCTION education_private.teacher_resource_preview(o text,a text,l public.education_level,p_resource text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE result jsonb; book public.resources;
BEGIN
 IF l IS NULL OR NOT (l=ANY(education_private.teacher_assignment_levels(o,a))) THEN
   RAISE EXCEPTION 'Education scope required' USING ERRCODE='42501';
 END IF;
 IF p_resource IS NULL THEN
   WITH gs AS MATERIALIZED (SELECT * FROM education_private.portal_resource_students(o,a,l)),
   gc AS MATERIALIZED (SELECT * FROM education_private.portal_resource_classes(o,a,l)),
   ids AS (SELECT resource_id FROM gs UNION SELECT resource_id FROM gc),
   books AS (SELECT b.*,sub.name AS subject_name,
       (SELECT count(*) FROM gs g WHERE g.resource_id=b.id) AS student_count,
       (SELECT count(*) FROM gc g WHERE g.resource_id=b.id) AS class_count
     FROM ids JOIN public.resources b ON b.id=ids.resource_id AND b.organization_id=o AND b.education_level=l
     JOIN public.subjects sub ON sub.id=b.subject_id AND sub.organization_id=o AND sub.education_level=l AND sub.is_active),
   page AS (SELECT * FROM books ORDER BY subject_name,name,id LIMIT 500)
   SELECT jsonb_build_object('educationLevel',l,'resourceCount',(SELECT count(*) FROM books),
     'resources',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'publisher',publisher,'subjectName',subject_name,'gradeLevel',grade_level,
      'totalPages',total_pages,'startPage',start_page,'endPage',end_page,'studentCount',student_count,'classCount',class_count) ORDER BY subject_name,name,id) FROM page),'[]'::jsonb))
   INTO result;
   RETURN result;
 END IF;
 SELECT * INTO book FROM public.resources r WHERE r.organization_id=o AND r.education_level=l AND r.id=p_resource AND NOT r.is_deleted AND NOT r.is_archived
 AND (EXISTS (SELECT 1 FROM education_private.portal_resource_classes(o,a,l) g WHERE g.resource_id=r.id)
   OR EXISTS (SELECT 1 FROM education_private.portal_resource_students(o,a,l) g WHERE g.resource_id=r.id));
 IF NOT FOUND THEN RAISE EXCEPTION 'Resource outside scope' USING ERRCODE='42501'; END IF;
 WITH gs AS MATERIALIZED (SELECT * FROM education_private.portal_resource_students(o,a,l) WHERE resource_id=book.id),
 gc AS MATERIALIZED (SELECT * FROM education_private.portal_resource_classes(o,a,l) WHERE resource_id=book.id),
 students AS (SELECT * FROM gs ORDER BY student_name,student_id LIMIT 500),
 classes AS (SELECT * FROM gc ORDER BY class_name,class_id LIMIT 500),
 topics AS MATERIALIZED (
   SELECT t.*,u.name AS unit_name FROM public.resource_topics t
   LEFT JOIN public.resource_units u ON u.id=t.resource_unit_id AND u.organization_id=o AND u.education_level=l AND u.resource_id=book.id
   WHERE t.organization_id=o AND t.education_level=l AND t.resource_id=book.id
     AND (t.resource_unit_id IS NULL OR (u.id IS NOT NULL AND u.archived_at IS NULL))),
 tests AS MATERIALIZED (SELECT rt.*,t.name AS topic_name,t.sort_order,t.unit_name FROM public.resource_tests rt
   JOIN topics t ON t.id=rt.resource_topic_id
   WHERE rt.organization_id=o AND rt.education_level=l AND rt.resource_id=book.id AND rt.state='PUBLISHED'),
 visible_tasks AS MATERIALIZED (SELECT t.id,t.student_id,t.is_completed,t.verification_status,
     t.start_page,t.end_page,t.status,coalesce(t.control_date,t.due_date,t.task_date) AS deadline,
     (t.student_completed_at AT TIME ZONE 'Europe/Istanbul')::date AS submitted
   FROM public.tasks t
   JOIN education_private.portal_visible_homework(o,a,l) v ON v.task_id=t.id
   WHERE t.organization_id=o AND t.education_level=l AND t.resource_id=book.id),
 -- Smaller rank wins, matching studentPageStatus. Unmarked pages are white.
 page_events AS (
   SELECT t.student_id,t.start_page AS lo,t.end_page AS hi,
     CASE WHEN t.verification_status='VERIFIED' THEN
            CASE WHEN t.status='LATE_COMPLETED' OR t.submitted>t.deadline THEN 1 ELSE 2 END
          WHEN t.verification_status='REJECTED' THEN 3
          WHEN t.is_completed THEN 4
          WHEN t.deadline < (now() AT TIME ZONE 'Europe/Istanbul')::date THEN 5 END AS priority
   FROM visible_tasks t
   UNION ALL
   SELECT r.student_id,r.start_page,r.end_page,4
   FROM public.study_records r
   WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=book.id AND NOT r.is_deleted
     AND (r.task_id IS NULL OR EXISTS (
       SELECT 1 FROM visible_tasks v WHERE v.id=r.task_id AND v.student_id=r.student_id))
 ),
 -- Clip events to each pupil's assignment and combine adjacent or overlapping spans.
 bands AS (
   SELECT s.student_id,e.priority,
     range_agg(int8range(greatest(e.lo,s.start_page)::bigint,least(e.hi,s.end_page)::bigint+1,'[)')) AS spans
   FROM students s JOIN page_events e ON e.student_id=s.student_id
   WHERE e.priority IS NOT NULL AND e.hi>=e.lo AND s.end_page>=s.start_page
     AND e.lo<=s.end_page AND e.hi>=s.start_page
   GROUP BY s.student_id,e.priority
 ),
 resolved AS (
   SELECT student_id,priority,spans - coalesce(
     range_agg(spans) OVER (PARTITION BY student_id ORDER BY priority ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),
     '{}'::int8multirange) AS spans
   FROM bands
 ),
 colors AS (
   SELECT student_id,jsonb_agg(jsonb_build_object('start',lower(part),'end',upper(part)-1,
     'color',(ARRAY['BLUE','GREEN','RED','YELLOW','RED'])[priority]) ORDER BY lower(part)) AS intervals
   FROM resolved CROSS JOIN LATERAL unnest(spans) AS pages(part)
   GROUP BY student_id
 ),
 progress AS (
   SELECT s.*,coalesce(c.intervals,'[]'::jsonb) AS page_colors,
      pages.completed_pages, pages.assigned_completed_pages,
      (SELECT count(DISTINCT x.resource_test_id) FROM public.student_test_progress p
         JOIN public.task_tests x ON x.id=p.task_test_id AND x.organization_id=o AND x.education_level=l AND x.student_id=s.student_id AND x.task_id=p.task_id AND x.inactive_at IS NULL
         JOIN tests rt ON rt.id=x.resource_test_id
         JOIN public.study_records r ON r.id=p.study_record_id AND r.organization_id=o AND r.education_level=l AND r.student_id=s.student_id AND r.task_id=p.task_id AND r.resource_id=book.id AND NOT r.is_deleted
         WHERE p.organization_id=o AND p.education_level=l AND p.student_id=s.student_id AND p.withdrawn_at IS NULL) AS completed_tests,
      (SELECT count(*) FROM visible_tasks t WHERE t.student_id=s.student_id) AS homework_count,
      (SELECT count(*) FROM visible_tasks t WHERE t.student_id=s.student_id AND t.is_completed) AS completed_homework,
      (SELECT coalesce(sum(r.actual_question_count),0) FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=s.student_id AND r.resource_id=book.id AND NOT r.is_deleted) AS questions,
      (SELECT coalesce(sum(r.duration_minutes),0) FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=s.student_id AND r.resource_id=book.id AND NOT r.is_deleted) AS minutes
   FROM students s LEFT JOIN colors c ON c.student_id=s.student_id
   -- Merge overlapping study intervals before counting, as in student_portal_snapshot.
   CROSS JOIN LATERAL (
     SELECT coalesce(sum(upper(span) - lower(span)), 0) AS completed_pages,
            coalesce(sum(greatest(0::bigint,
              least(upper(span), s.end_page::bigint + 1) - greatest(lower(span), s.start_page::bigint)
            )) FILTER (WHERE s.start_page IS NOT NULL AND s.end_page IS NOT NULL), 0) AS assigned_completed_pages
     FROM unnest((
       SELECT range_agg(int8range(greatest(r.start_page, 1)::bigint,
                                  least(r.end_page, book.total_pages)::bigint + 1, '[)'))
       FROM public.study_records r
       WHERE r.organization_id = o AND r.education_level = l
         AND r.resource_id = book.id AND r.student_id = s.student_id AND NOT r.is_deleted
         AND r.start_page IS NOT NULL AND r.end_page >= r.start_page
         AND r.end_page >= 1 AND (book.total_pages IS NULL OR r.start_page <= book.total_pages)
     )) AS ranges(span)
   ) pages
 )
 SELECT jsonb_build_object('educationLevel',l,'resourceId',book.id,'studentCount',(SELECT count(*) FROM gs),'classCount',(SELECT count(*) FROM gc),
   'topicCount',(SELECT count(*) FROM topics),'testCount',(SELECT count(*) FROM tests),'questionCount',(SELECT coalesce(sum(question_count),0) FROM tests),
   'classes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',class_id,'name',class_name) ORDER BY class_name,class_id) FROM classes),'[]'::jsonb),
   'topics',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'unitName',unit_name,'startPage',start_page,'endPage',end_page)
      ORDER BY sort_order,id) FROM (SELECT * FROM topics ORDER BY sort_order,id LIMIT 500) t),'[]'::jsonb),
   'tests',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'topicName',topic_name,'unitName',unit_name,'number',test_number,'questions',question_count,'startPage',start_page,'endPage',end_page)
      ORDER BY sort_order,test_number,id) FROM (SELECT * FROM tests ORDER BY sort_order,test_number,id LIMIT 2000) t),'[]'::jsonb),
   'students',coalesce((SELECT jsonb_agg(jsonb_build_object('id',student_id,'name',student_name,'className',class_name,'source',source,
     'startPage',start_page,'endPage',end_page,'completedPages',completed_pages,'assignedCompletedPages',assigned_completed_pages,'pageColors',page_colors,'completedTests',completed_tests,
     'homeworkCount',homework_count,'completedHomework',completed_homework,'questions',questions,'minutes',minutes) ORDER BY student_name,student_id) FROM progress),'[]'::jsonb))
 INTO result;
 RETURN result;
END
$$;
