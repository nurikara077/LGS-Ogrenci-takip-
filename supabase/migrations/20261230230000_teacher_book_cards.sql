-- 183. Assigned-page progress for the teacher library or a single visible pupil.
CREATE FUNCTION education_private.teacher_book_cards(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE result jsonb;
BEGIN
 IF l IS NULL OR NOT coalesce(l=ANY(education_private.teacher_assignment_levels(o,a)),false)
   OR (p_student IS NOT NULL AND NOT EXISTS (
     SELECT FROM education_private.portal_learning_students(o,a,l) s WHERE s.id=p_student)) THEN
   RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 WITH gs AS MATERIALIZED (
   SELECT DISTINCT resource_id,student_id,start_page,end_page
   FROM education_private.portal_resource_students(o,a,l)
   WHERE p_student IS NULL OR student_id=p_student
 ), gc AS MATERIALIZED (
   SELECT * FROM education_private.portal_resource_classes(o,a,l) WHERE p_student IS NULL
 ), ids AS (SELECT resource_id FROM gs UNION SELECT resource_id FROM gc),
 books AS (
   SELECT b.id,b.name,b.publisher,b.grade_level,b.total_pages,b.start_page,b.end_page,sub.name AS subject_name
   FROM ids JOIN public.resources b ON b.id=ids.resource_id AND b.organization_id=o AND b.education_level=l
   JOIN public.subjects sub ON sub.id=b.subject_id AND sub.organization_id=o AND sub.education_level=l AND sub.is_active
   WHERE NOT b.is_archived AND NOT b.is_deleted
 ), page AS MATERIALIZED (SELECT * FROM books ORDER BY subject_name,name,id LIMIT 500),
 bounds AS (
   SELECT b.id,g.student_id,g.start_page AS lo,g.end_page AS hi,
     g.start_page>0 AND g.end_page>=g.start_page AND (b.total_pages IS NULL OR g.end_page<=b.total_pages) AS valid
   FROM page b JOIN gs g ON g.resource_id=b.id
 ), spans AS (
   SELECT x.id,x.student_id,range_agg(int8range(greatest(x.lo,r.start_page)::bigint,
      least(x.hi,r.end_page)::bigint+1,'[)')) AS covered
   FROM bounds x JOIN public.study_records r ON r.resource_id=x.id AND r.student_id=x.student_id
     AND r.organization_id=o AND r.education_level=l AND NOT r.is_deleted
   WHERE x.valid AND r.start_page IS NOT NULL AND r.end_page>=r.start_page
     AND r.start_page<=x.hi AND r.end_page>=x.lo
   GROUP BY x.id,x.student_id
 ), progress AS (
   SELECT x.id,count(*) AS pupils,min(x.lo) AS lo,max(x.hi) AS hi,
     CASE WHEN bool_and(x.valid IS TRUE) THEN sum(x.hi::bigint-x.lo+1) END AS total,
     coalesce(sum((SELECT sum(upper(part)-lower(part)) FROM unnest(s.covered) part)),0) AS done
   FROM bounds x LEFT JOIN spans s USING(id,student_id) GROUP BY x.id
 )
 SELECT jsonb_build_object('educationLevel',l,'studentId',p_student,'resourceCount',(SELECT count(*) FROM books),
   'resources',coalesce(jsonb_agg(jsonb_build_object(
    'id',b.id,'name',b.name,'publisher',b.publisher,'subjectName',b.subject_name,'gradeLevel',b.grade_level,
    'totalPages',b.total_pages,'startPage',CASE WHEN p_student IS NULL THEN b.start_page ELSE p.lo END,
    'endPage',CASE WHEN p_student IS NULL THEN b.end_page ELSE p.hi END,
    'studentCount',coalesce(p.pupils,0),'classCount',(SELECT count(*) FROM gc WHERE resource_id=b.id),
    'assignedPages',p.total,'finishedPages',CASE WHEN p.total IS NOT NULL THEN p.done END
   ) ORDER BY b.subject_name,b.name,b.id),'[]'::jsonb)) INTO result
 FROM page b LEFT JOIN progress p ON p.id=b.id;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION education_private.teacher_book_cards(text,text,public.education_level,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_book_cards(text,text,public.education_level,text) TO service_role;
CREATE FUNCTION public.education_teacher_book_cards(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_book_cards(o,a,l,p_student) $$;
REVOKE ALL ON FUNCTION public.education_teacher_book_cards(text,text,public.education_level,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION public.education_teacher_book_cards(text,text,public.education_level,text) TO service_role;
