-- 125. Enrich only the LGS branch of the existing scoped read functions.
-- No new endpoints or permissions. Match the same result revision as school_exam_analytics.
DO $migration$
DECLARE
  fn regprocedure;
  src text;
  anchor constant text := $old$'id',r.id,'examType','LGS','title',r.title$old$;
  enriched constant text := $new$'id',r.id,'examType','LGS','title',r.title,
     'lgsPoint',(SELECT ep.points->'LGS'
                 FROM education_private.reported_exam_points ep
                 WHERE ep.org=o AND ep.level=l AND ep.student_id=r.student_id
                   AND ep.result_id=r.id::text AND ep.digest=md5(r.subject_scores::text))$new$;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'education_private.teacher_exam_preview(text,text,public.education_level,text)'::regprocedure,
    'education_private.student_portal_snapshot(text,text,public.education_level)'::regprocedure
  ] LOOP
    src := pg_get_functiondef(fn);
    IF cardinality(string_to_array(src,anchor)) <> 2 OR position('lgsPoint' in src)>0
       OR position('public.student_exam_results' in src)=0 THEN
      RAISE EXCEPTION 'Unexpected LGS projection in %',fn;
    END IF;
    EXECUTE replace(src,anchor,enriched);
  END LOOP;
END $migration$;
