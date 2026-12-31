-- 184. Enrich personal cards only. Keep the 183 scope checks and ordering.
CREATE FUNCTION education_private.teacher_book_homework(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE cards jsonb; enriched jsonb;
BEGIN
 cards := education_private.teacher_book_cards(o,a,l,p_student);
 IF p_student IS NULL OR jsonb_array_length(cards->'resources')=0 THEN RETURN cards; END IF;
 WITH books AS MATERIALIZED (
   SELECT item,ord FROM jsonb_array_elements(cards->'resources') WITH ORDINALITY AS x(item,ord)
 ), owned AS (
   SELECT DISTINCT t.resource_id,t.id,
     CASE WHEN v.verification_status='VERIFIED' THEN true
          WHEN v.verification_status='REJECTED' THEN false
          ELSE v.is_completed OR v.status IN ('COMPLETED','LATE_COMPLETED') END AS done
   FROM education_private.portal_visible_homework(o,a,l) v
   JOIN public.tasks t ON t.id=v.task_id AND t.student_id=p_student
     AND t.organization_id=o AND t.education_level=l AND NOT t.is_deleted
   JOIN public.teachers p ON p.id=t.teacher_id AND p.user_id=a AND p.organization_id=o
     AND p.education_level=l AND p.is_active
   WHERE v.student_id=p_student AND v.resource_name IS NOT NULL
 ), counts AS (
   SELECT resource_id,count(*) AS assigned,count(*) FILTER(WHERE done) AS completed
   FROM owned GROUP BY resource_id
 )
 SELECT jsonb_agg(b.item || jsonb_build_object('homework',jsonb_build_object(
    'assigned',coalesce(c.assigned,0),'completed',coalesce(c.completed,0))) ORDER BY b.ord)
 INTO enriched FROM books b LEFT JOIN counts c ON c.resource_id=b.item->>'id';
 RETURN jsonb_set(cards,'{resources}',enriched);
END $$;
REVOKE ALL ON FUNCTION education_private.teacher_book_homework(text,text,public.education_level,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_book_homework(text,text,public.education_level,text) TO service_role;

CREATE OR REPLACE FUNCTION public.education_teacher_book_cards(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_book_homework(o,a,l,p_student) $$;
