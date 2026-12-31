-- Use the authorized roster's actual grade, including for custom section names.
DO $migration$
DECLARE
  src text := pg_get_functiondef('education_private.school_exam_analytics(text,text,public.education_level,jsonb)'::regprocedure);
  fields constant text := 'SELECT s.id,s.name,s.class_id,s.class_name FROM education_private.admin_school_students';
  grouping constant text := 'SELECT class_id,class_name,count(*) n FROM roster GROUP BY class_id,class_name';
  projection constant text := $old$'studentCount',n$old$;
BEGIN
  IF strpos(src, $done$'gradeLevel',grade_level$done$)>0 THEN RETURN; END IF;
  IF cardinality(string_to_array(src,fields))<>2 OR cardinality(string_to_array(src,grouping))<>2
     OR cardinality(string_to_array(src,projection))<>2 THEN
    RAISE EXCEPTION 'Unexpected exam analytics roster';
  END IF;
  src := replace(src,fields,'SELECT s.id,s.name,s.class_id,s.class_name,s.grade_level FROM education_private.admin_school_students');
  src := replace(src,grouping,'SELECT class_id,class_name,count(*) n,CASE WHEN class_id IS NOT NULL AND count(grade_level)=count(*) AND min(grade_level)=max(grade_level) THEN min(grade_level) END grade_level FROM roster GROUP BY class_id,class_name');
  EXECUTE replace(src,projection,$new$'studentCount',n,'gradeLevel',grade_level$new$);
END $migration$;
