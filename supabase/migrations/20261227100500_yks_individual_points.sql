-- 126. Enrich only the YKS branch of the existing scoped read functions.
-- No new endpoints or permissions. Match the same result revision as school_exam_analytics.
DO $migration$
DECLARE
  fn regprocedure;
  src text;
  anchor constant text := $old$'id',r.id,'examType',r.exam_type,'title',r.title$old$;
  enriched constant text := $new$'id',r.id,'examType',r.exam_type,'title',r.title,
     'yksPoints',(SELECT ep.points
                 FROM education_private.reported_exam_points ep
                 WHERE ep.org=o AND ep.level=l AND ep.student_id=r.student_id
                   AND ep.result_id=r.id::text AND ep.digest=md5(r.scores::text))$new$;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'education_private.teacher_exam_preview(text,text,public.education_level,text)'::regprocedure,
    'education_private.student_portal_snapshot(text,text,public.education_level)'::regprocedure
  ] LOOP
    src := pg_get_functiondef(fn);
    IF cardinality(string_to_array(src,anchor)) <> 2 OR position('yksPoints' in src)>0
       OR position('education_private.yks_exam_results' in src)=0 THEN
      RAISE EXCEPTION 'Unexpected YKS projection in %',fn;
    END IF;
    EXECUTE replace(src,anchor,enriched);
  END LOOP;
END $migration$;
