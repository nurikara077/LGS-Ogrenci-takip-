-- 187. Only enrich already scoped personal cards. Page homework remains independent.
CREATE FUNCTION education_private.teacher_catalogue_progress(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE cards jsonb; enriched jsonb;
BEGIN
 cards := education_private.teacher_book_homework(o,a,l,p_student);
 IF p_student IS NULL OR jsonb_array_length(cards->'resources')=0 THEN RETURN cards; END IF;
 WITH books AS MATERIALIZED (
   SELECT item,ord FROM jsonb_array_elements(cards->'resources') WITH ORDINALITY AS x(item,ord)
 ), tests AS MATERIALIZED (
   SELECT rt.resource_id,rt.id,rt.revision,q.id AS topic_id,q.name AS topic_name,q.sort_order,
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
 ), solved AS (
   SELECT t.resource_id,t.id FROM tests t
   JOIN education_private.catalogue_attempts ca ON ca.test_id=t.id AND ca.revision=t.revision
     AND ca.organization_id=o AND ca.education_level=l AND ca.student_id=p_student
   UNION
   SELECT t.resource_id,t.id FROM tests t
   JOIN public.task_tests x ON x.resource_test_id=t.id AND x.organization_id=o AND x.education_level=l
     AND x.student_id=p_student AND x.inactive_at IS NULL
   JOIN public.student_test_progress p ON p.task_test_id=x.id AND p.task_id=x.task_id AND p.organization_id=o
     AND p.education_level=l AND p.student_id=p_student AND p.withdrawn_at IS NULL
   JOIN public.study_records r ON r.id=p.study_record_id AND r.organization_id=o AND r.education_level=l
     AND r.student_id=p_student AND r.task_id=p.task_id AND r.resource_id=t.resource_id AND NOT r.is_deleted
 ), topics AS (
   SELECT t.resource_id,t.topic_id,t.topic_name,t.unit_id,t.unit_name,t.sort_order,
     count(*) AS total,count(s.id) AS completed
   FROM tests t LEFT JOIN solved s USING(resource_id,id)
   GROUP BY t.resource_id,t.topic_id,t.topic_name,t.unit_id,t.unit_name,t.sort_order
 ), summary AS (
   SELECT resource_id,jsonb_agg(jsonb_build_object('id',topic_id,'name',topic_name,
     'unitId',unit_id,'unitName',unit_name,'total',total,'completed',completed)
     ORDER BY unit_name,unit_id,sort_order,topic_id) AS rows
   FROM topics GROUP BY resource_id
 )
 SELECT jsonb_agg(b.item || jsonb_build_object('catalogueTopics',coalesce(s.rows,'[]'::jsonb)) ORDER BY b.ord)
 INTO enriched FROM books b LEFT JOIN summary s ON s.resource_id=b.item->>'id';
 RETURN jsonb_set(cards,'{resources}',enriched);
END $$;
REVOKE ALL ON FUNCTION education_private.teacher_catalogue_progress(text,text,public.education_level,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_catalogue_progress(text,text,public.education_level,text) TO service_role;
CREATE OR REPLACE FUNCTION public.education_teacher_book_cards(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_catalogue_progress(o,a,l,p_student) $$;
