-- Staging only. Teacher library is read-only; catalog and assignment mutations remain admin-only.
CREATE OR REPLACE FUNCTION education_private.portal_resource_classes(o text,a text,l public.education_level)
RETURNS TABLE(resource_id text,class_id text,class_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 SELECT DISTINCT b.id,c.id,c.name
 FROM public.teacher_class_relations tr
 JOIN public.teachers t ON t.id=tr.teacher_id AND t.organization_id=o AND t.education_level=l AND t.is_active
 JOIN public.users u ON u.id=t.user_id AND u.organization_id=o AND u.role='TEACHER' AND u.is_active
 JOIN public.classes c ON c.id=tr.class_id AND c.organization_id=o AND c.education_level=l AND c.is_active
 JOIN public.subjects sub ON sub.id=tr.subject_id AND sub.organization_id=o AND sub.education_level=l AND sub.is_active
 JOIN public.class_resource_assignments ca ON ca.class_id=c.id AND ca.organization_id=o AND ca.education_level=l AND ca.is_active
 JOIN public.resources b ON b.id=ca.resource_id AND b.organization_id=o AND b.education_level=l AND b.subject_id=sub.id AND NOT b.is_deleted AND NOT b.is_archived
 WHERE tr.organization_id=o AND tr.education_level=l AND tr.is_active AND t.user_id=a
 AND ((l='MIDDLE_SCHOOL' AND c.grade_level BETWEEN 5 AND 8 AND b.grade_level BETWEEN 5 AND 8)
   OR (l='HIGH_SCHOOL' AND c.grade_level BETWEEN 9 AND 12 AND b.grade_level BETWEEN 9 AND 12))
$$;
CREATE OR REPLACE FUNCTION education_private.portal_resource_students(o text,a text,l public.education_level)
RETURNS TABLE(resource_id text,student_id text,student_name text,class_id text,class_name text,source text,start_page integer,end_page integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 WITH targets AS MATERIALIZED (SELECT * FROM education_private.portal_homework_targets(o,a,l)),
 class_grants AS (
   SELECT DISTINCT g.resource_id,s.id AS student_id,u.display_name AS student_name,g.class_id,g.class_name,
     'CLASS'::text AS source,b.start_page,b.end_page
   FROM education_private.portal_resource_classes(o,a,l) g
   JOIN public.resources b ON b.id=g.resource_id AND b.organization_id=o AND b.education_level=l
   JOIN public.students s ON s.class_id=g.class_id AND s.organization_id=o AND s.education_level=l AND s.is_active
   JOIN public.users u ON u.id=s.user_id AND u.organization_id=o AND u.role='STUDENT' AND u.is_active
 ), individual_grants AS (
   SELECT DISTINCT b.id AS resource_id,s.id AS student_id,u.display_name AS student_name,s.class_id,c.name AS class_name,
     'STUDENT'::text AS source,
     CASE WHEN coalesce(b.start_page,sa.assigned_start_page)>0 THEN greatest(b.start_page,sa.assigned_start_page) END AS start_page,
     least(b.end_page,sa.assigned_end_page) AS end_page
   FROM public.student_resource_assignments sa
   JOIN public.resources b ON b.id=sa.resource_id AND b.organization_id=o AND b.education_level=l AND NOT b.is_archived AND NOT b.is_deleted
   JOIN public.subjects sub ON sub.id=b.subject_id AND sub.organization_id=o AND sub.education_level=l AND sub.is_active
   JOIN public.students s ON s.id=sa.student_id AND s.organization_id=o AND s.education_level=l AND s.is_active
   JOIN public.users u ON u.id=s.user_id AND u.organization_id=o AND u.role='STUDENT' AND u.is_active
   LEFT JOIN public.classes c ON c.id=s.class_id AND c.organization_id=o AND c.education_level=l AND c.is_active
   WHERE sa.organization_id=o AND sa.education_level=l AND sa.is_active AND sa.status='ACTIVE'
     AND ((l='MIDDLE_SCHOOL' AND b.grade_level BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND b.grade_level BETWEEN 9 AND 12))
     AND (EXISTS (SELECT 1 FROM targets x WHERE x.student_id=s.id AND x.subject_id=sub.id)
       OR (s.class_id IS NULL AND EXISTS (SELECT 1 FROM targets x WHERE x.student_id=s.id)))
     AND NOT EXISTS (SELECT 1 FROM class_grants g WHERE g.resource_id=b.id AND g.student_id=s.id)
 )
 SELECT * FROM class_grants
 UNION ALL
 SELECT g.resource_id,g.student_id,g.student_name,g.class_id,g.class_name,g.source,max(g.start_page),min(g.end_page) FROM individual_grants g GROUP BY 1,2,3,4,5,6
$$;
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
 visible_tasks AS MATERIALIZED (SELECT t.id,t.student_id,t.is_completed,t.verification_status FROM public.tasks t
   JOIN education_private.portal_visible_homework(o,a,l) v ON v.task_id=t.id
   WHERE t.organization_id=o AND t.education_level=l AND t.resource_id=book.id),
 progress AS (
   SELECT s.*,
      (SELECT count(DISTINCT p.page_number) FROM public.completed_pages p WHERE p.organization_id=o AND p.education_level=l
        AND p.resource_id=book.id AND p.student_id=s.student_id AND p.page_number BETWEEN 1 AND book.total_pages) AS completed_pages,
      (SELECT count(DISTINCT p.page_number) FROM public.completed_pages p WHERE p.organization_id=o AND p.education_level=l
        AND p.resource_id=book.id AND p.student_id=s.student_id AND p.page_number BETWEEN s.start_page AND s.end_page
        AND p.page_number BETWEEN 1 AND book.total_pages) AS assigned_completed_pages,
      (SELECT count(DISTINCT x.resource_test_id) FROM public.student_test_progress p
         JOIN public.task_tests x ON x.id=p.task_test_id AND x.organization_id=o AND x.education_level=l AND x.student_id=s.student_id AND x.task_id=p.task_id AND x.inactive_at IS NULL
         JOIN tests rt ON rt.id=x.resource_test_id
         JOIN public.study_records r ON r.id=p.study_record_id AND r.organization_id=o AND r.education_level=l AND r.student_id=s.student_id AND r.task_id=p.task_id AND r.resource_id=book.id AND NOT r.is_deleted
         WHERE p.organization_id=o AND p.education_level=l AND p.student_id=s.student_id AND p.withdrawn_at IS NULL) AS completed_tests,
      (SELECT count(*) FROM visible_tasks t WHERE t.student_id=s.student_id) AS homework_count,
      (SELECT count(*) FROM visible_tasks t WHERE t.student_id=s.student_id AND t.is_completed) AS completed_homework,
      (SELECT coalesce(sum(r.actual_question_count),0) FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=s.student_id AND r.resource_id=book.id AND NOT r.is_deleted) AS questions,
      (SELECT coalesce(sum(r.duration_minutes),0) FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=s.student_id AND r.resource_id=book.id AND NOT r.is_deleted) AS minutes
   FROM students s
 )
 SELECT jsonb_build_object('educationLevel',l,'resourceId',book.id,'studentCount',(SELECT count(*) FROM gs),'classCount',(SELECT count(*) FROM gc),
   'topicCount',(SELECT count(*) FROM topics),'testCount',(SELECT count(*) FROM tests),'questionCount',(SELECT coalesce(sum(question_count),0) FROM tests),
   'classes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',class_id,'name',class_name) ORDER BY class_name,class_id) FROM classes),'[]'::jsonb),
   'topics',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'unitName',unit_name,'startPage',start_page,'endPage',end_page)
      ORDER BY sort_order,id) FROM (SELECT * FROM topics ORDER BY sort_order,id LIMIT 500) t),'[]'::jsonb),
   'tests',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'topicName',topic_name,'unitName',unit_name,'number',test_number,'questions',question_count,'startPage',start_page,'endPage',end_page)
      ORDER BY sort_order,test_number,id) FROM (SELECT * FROM tests ORDER BY sort_order,test_number,id LIMIT 2000) t),'[]'::jsonb),
   'students',coalesce((SELECT jsonb_agg(jsonb_build_object('id',student_id,'name',student_name,'className',class_name,'source',source,
     'startPage',start_page,'endPage',end_page,'completedPages',completed_pages,'assignedCompletedPages',assigned_completed_pages,'completedTests',completed_tests,
     'homeworkCount',homework_count,'completedHomework',completed_homework,'questions',questions,'minutes',minutes) ORDER BY student_name,student_id) FROM progress),'[]'::jsonb))
 INTO result;
 RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION public.education_teacher_resource_preview(o text,a text,l public.education_level,p_resource text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_resource_preview(o,a,l,p_resource) $$;
REVOKE ALL ON FUNCTION education_private.portal_resource_classes(text,text,public.education_level),education_private.portal_resource_students(text,text,public.education_level),
 education_private.teacher_resource_preview(text,text,public.education_level,text),public.education_teacher_resource_preview(text,text,public.education_level,text)
 FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_resource_preview(text,text,public.education_level,text),public.education_teacher_resource_preview(text,text,public.education_level,text)
 TO service_role;
