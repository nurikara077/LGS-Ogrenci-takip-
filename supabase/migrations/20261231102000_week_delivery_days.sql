-- 194. Include carry-over deliveries even without pages or a control date.
-- Preserve the existing authorization, order and paging in all three active reads.
DO $week$
DECLARE
 fn regprocedure;
 source text;
 delivery text;
 marker constant text := 'OR t.control_date BETWEEN p_start AND p_start+6';
BEGIN
 FOREACH fn IN ARRAY ARRAY[
  'education_private.teacher_weekly_preview(text,text,public.education_level,text,date)'::regprocedure,
  'education_private.teacher_weekly_page(text,text,public.education_level,text,date,integer)'::regprocedure,
  'education_private.student_weekly_page(text,text,public.education_level,date,integer)'::regprocedure
 ] LOOP
  source:=pg_get_functiondef(fn);
  delivery:=CASE WHEN position('portal_visible_homework' in source)>0 THEN 'h' ELSE 't' END
    ||'.due_date BETWEEN p_start AND p_start+6';
  IF position(delivery in source)>0 THEN CONTINUE; END IF;
  IF cardinality(string_to_array(source,marker))<>2 OR position('task_date<=p_start+6' in source)=0 THEN
   RAISE EXCEPTION 'Unexpected weekly query: %',fn;
  END IF;
  EXECUTE replace(source,marker,'OR '||delivery||chr(10)||'      '||marker);
 END LOOP;
END $week$;
