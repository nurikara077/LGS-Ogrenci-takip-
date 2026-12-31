-- 186. One homework state per page, independent of recorded study progress.
CREATE OR REPLACE FUNCTION education_private.teacher_book_homework(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE cards jsonb; enriched jsonb;
BEGIN
 cards := education_private.teacher_book_cards(o,a,l,p_student);
 IF p_student IS NULL OR jsonb_array_length(cards->'resources')=0 THEN RETURN cards; END IF;
 WITH books AS MATERIALIZED (
   SELECT item,ord FROM jsonb_array_elements(cards->'resources') WITH ORDINALITY AS x(item,ord)
 ), owned AS (
   SELECT DISTINCT t.resource_id,t.id,v.start_page,v.end_page,v.verification_status,v.due_date,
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
 ), clipped AS (
   SELECT t.resource_id,greatest(t.start_page,(b.item->>'startPage')::int) AS lo,
     least(t.end_page,(b.item->>'endPage')::int) AS hi,
     CASE WHEN t.verification_status='VERIFIED' THEN 1
          WHEN t.verification_status='REJECTED' THEN 2
          WHEN t.done THEN 3
          WHEN t.due_date < (now() AT TIME ZONE 'Europe/Istanbul')::date THEN 4
          ELSE 5 END AS priority
   FROM owned t JOIN books b ON b.item->>'id'=t.resource_id
   WHERE t.start_page>0 AND t.end_page>=t.start_page
     AND (b.item->>'startPage')::int>0 AND (b.item->>'endPage')::int IS NOT NULL
 ), grouped AS (
   SELECT resource_id,priority,range_agg(int8range(lo::bigint,hi::bigint+1,'[)')) AS spans
   FROM clipped WHERE hi>=lo GROUP BY resource_id,priority
 ), disjoint AS (
   SELECT resource_id,priority,spans - coalesce(
     range_agg(spans) OVER (PARTITION BY resource_id ORDER BY priority ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),
     '{}'::int8multirange) AS remaining
   FROM grouped
 ), states AS (
   SELECT resource_id,jsonb_agg(jsonb_build_object('start',lower(part),'end',upper(part)-1,
     'state',(ARRAY['DONE','MISSED','DONE','MISSED','ASSIGNED'])[priority]) ORDER BY lower(part)) AS bands
   FROM disjoint CROSS JOIN LATERAL unnest(remaining) part GROUP BY resource_id
 )
 SELECT jsonb_agg(b.item || jsonb_build_object('pageStates',coalesce(s.bands,'[]'::jsonb),'homework',jsonb_build_object(
    'assigned',coalesce(c.assigned,0),'completed',coalesce(c.completed,0))) ORDER BY b.ord)
 INTO enriched FROM books b LEFT JOIN counts c ON c.resource_id=b.item->>'id'
 LEFT JOIN states s ON s.resource_id=b.item->>'id';
 RETURN jsonb_set(cards,'{resources}',enriched);
END $$;
