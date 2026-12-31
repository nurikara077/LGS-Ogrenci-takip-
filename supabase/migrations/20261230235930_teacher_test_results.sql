-- 188. Select one valid result for each visible published test.
CREATE OR REPLACE FUNCTION education_private.teacher_catalogue_progress(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE cards jsonb; enriched jsonb;
BEGIN
 cards := education_private.teacher_book_homework(o,a,l,p_student);
 IF p_student IS NULL OR jsonb_array_length(cards->'resources')=0 THEN RETURN cards; END IF;
 WITH books AS MATERIALIZED (
   SELECT item,ord FROM jsonb_array_elements(cards->'resources') WITH ORDINALITY AS x(item,ord)
 ), tests AS MATERIALIZED (
   SELECT rt.resource_id,rt.id,rt.revision,rt.test_number,rt.question_count,q.id AS topic_id,q.name AS topic_name,q.sort_order,
     u.id AS unit_id,u.name AS unit_name
   FROM books b JOIN public.resource_tests rt ON rt.resource_id=b.item->>'id'
     AND rt.organization_id=o AND rt.education_level=l AND rt.state='PUBLISHED'
   JOIN public.resource_topics q ON q.id=rt.resource_topic_id AND q.resource_id=rt.resource_id
     AND q.organization_id=o AND q.education_level=l
   LEFT JOIN public.resource_units u ON u.id=q.resource_unit_id AND u.resource_id=rt.resource_id
     AND u.organization_id=o AND u.education_level=l
   WHERE (q.resource_unit_id IS NULL OR (u.id IS NOT NULL AND u.archived_at IS NULL))
     AND (rt.start_page IS NULL OR rt.start_page >= (b.item->>'startPage')::int)
     AND (rt.end_page IS NULL OR rt.end_page <= (b.item->>'endPage')::int)
 ), latest AS (
   SELECT DISTINCT ON (p.task_test_id) p.*
   FROM public.student_test_progress p
   WHERE p.organization_id=o AND p.education_level=l AND p.student_id=p_student
   ORDER BY p.task_test_id,p.revision DESC NULLS LAST,p.study_record_id DESC
 ), candidates AS (
   SELECT t.resource_id,t.id,ca.correct,ca.incorrect,ca.blank,'INDEPENDENT' AS approval,
     0 AS priority,r.studied_on,ca.revision,r.id AS record_id
   FROM tests t JOIN education_private.catalogue_attempts ca ON ca.test_id=t.id AND ca.revision=t.revision
     AND ca.organization_id=o AND ca.education_level=l AND ca.student_id=p_student
   JOIN public.study_records r ON r.id=ca.study_id AND r.organization_id=o AND r.education_level=l
     AND r.student_id=p_student AND r.resource_id=t.resource_id AND NOT r.is_deleted
   UNION ALL
   SELECT t.resource_id,t.id,p.correct_count,p.incorrect_count,p.blank_count,
     CASE WHEN v.verification_status='VERIFIED' THEN 'VERIFIED'
          WHEN v.verification_status='REJECTED' THEN 'REJECTED' ELSE 'PENDING' END,
     1,r.studied_on,p.revision,r.id
   FROM tests t JOIN public.task_tests x ON x.resource_test_id=t.id AND x.organization_id=o AND x.education_level=l
     AND x.student_id=p_student AND x.inactive_at IS NULL AND x.question_count=t.question_count
   JOIN latest p ON p.task_test_id=x.id AND p.task_id=x.task_id AND p.withdrawn_at IS NULL
   JOIN education_private.portal_visible_homework(o,a,l) v ON v.task_id=x.task_id AND v.student_id=p_student
   JOIN public.study_records r ON r.id=p.study_record_id AND r.organization_id=o AND r.education_level=l
     AND r.student_id=p_student AND r.task_id=p.task_id AND r.resource_id=t.resource_id AND NOT r.is_deleted
 ), solved AS (
   SELECT DISTINCT ON (c.resource_id,c.id) c.*
   FROM candidates c JOIN tests t USING(resource_id,id)
   WHERE c.correct>=0 AND c.incorrect>=0 AND c.blank>=0 AND c.correct::bigint+c.incorrect>0
     AND c.correct::bigint+c.incorrect+c.blank=t.question_count
   ORDER BY c.resource_id,c.id,c.priority DESC,c.studied_on DESC NULLS LAST,c.revision DESC NULLS LAST,c.record_id DESC
 ), topics AS (
   SELECT t.resource_id,t.topic_id,t.topic_name,t.unit_id,t.unit_name,t.sort_order,
     count(*) AS total,count(s.id) AS completed,
     jsonb_agg(jsonb_build_object('id',t.id,'number',t.test_number,'questions',t.question_count,
       'result',CASE WHEN s.id IS NOT NULL THEN jsonb_build_object('correct',s.correct,'incorrect',s.incorrect,
       'blank',s.blank,'approval',s.approval) END) ORDER BY t.test_number,t.id) AS details
   FROM tests t LEFT JOIN solved s USING(resource_id,id)
   GROUP BY t.resource_id,t.topic_id,t.topic_name,t.unit_id,t.unit_name,t.sort_order
 ), summary AS (
   SELECT resource_id,jsonb_agg(jsonb_build_object('id',topic_id,'name',topic_name,
     'unitId',unit_id,'unitName',unit_name,'total',total,'completed',completed,'tests',details)
     ORDER BY unit_name,unit_id,sort_order,topic_id) AS rows
   FROM topics GROUP BY resource_id
 )
 SELECT jsonb_agg(b.item || jsonb_build_object('catalogueTopics',coalesce(s.rows,'[]'::jsonb)) ORDER BY b.ord)
 INTO enriched FROM books b LEFT JOIN summary s ON s.resource_id=b.item->>'id';
 RETURN jsonb_set(cards,'{resources}',enriched);
END $$;
