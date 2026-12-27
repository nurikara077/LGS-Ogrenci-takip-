DO $test$
DECLARE
 o text:='edu-learning-'||gen_random_uuid()::text; a text:=o||'-actor'; l public.education_level;
 k text; c text; b text; t text; s text; r uuid; p jsonb; j jsonb; target jsonb; ids jsonb; page_id text; test_id text; simple_id text; manage jsonb; tok text; test_item uuid; today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date; monday date:=date_trunc('week',today)::date; key uuid; wk date; expected text[]; got text[]; before_summary jsonb; offset_n int;
BEGIN
 IF has_function_privilege('anon','public.education_teacher_reports_preview(text,text,public.education_level,text,text,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.education_teacher_reports_preview(text,text,public.education_level,text,text,text)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.education_teacher_reports_preview(text,text,public.education_level,text,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Invalid management grants'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic assignments',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Teacher','TEACHER');
  FOREACH l IN ARRAY ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[] LOOP
   k:=CASE WHEN l='MIDDLE_SCHOOL' THEN 'm' ELSE 'h' END; c:=o||'-c'||k; b:=o||'-b'||k; t:=o||'-t'||k;s:=o||'-s'||k;r:=gen_random_uuid();
   INSERT INTO public.subjects(id,organization_id,name,code,education_level) VALUES(s,o,'Subject '||k,k,l);
   INSERT INTO public.classes(id,organization_id,name,grade_level,academic_year,education_level)
      VALUES(c,o,'Class '||k,CASE WHEN k='m' THEN 8 ELSE 9 END,'2026-2027',l);
   INSERT INTO public.teachers(id,organization_id,user_id,branch_subject_id,education_level) VALUES(t,o,a,s,l);
   INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id)
      VALUES(o||'-rel'||k,o,l,t,c,s);
   INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES
     (o||'-u1'||k,o,o||'-u1'||k||'@example.invalid','Pupil 1','STUDENT'),(o||'-u2'||k,o,o||'-u2'||k||'@example.invalid','Pupil 2','STUDENT');
   INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,o||'-u1'||k,l),(o,o||'-u2'||k,l) ON CONFLICT DO NOTHING;
   INSERT INTO public.students(id,organization_id,user_id,class_id,education_level) VALUES
     (o||'-p1'||k,o,o||'-u1'||k,c,l),(o||'-p2'||k,o,o||'-u2'||k,c,l);
   FOR scenario IN 1..2 LOOP
    BEGIN
     wk:=monday-560;
     INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,task_type,task_date,due_date,status,is_completed,verification_status,target_question_count)
     SELECT o||'-task'||k||i,o,l,o||'-p1'||k,t,s,'QUESTION_TARGET',d,d,
       CASE WHEN i<=502 THEN 'COMPLETED' ELSE 'PLANNED' END,i<=502,
       CASE WHEN i<=502 THEN 'VERIFIED' ELSE 'PENDING' END,10
     FROM generate_series(1,510) i CROSS JOIN LATERAL
       (SELECT CASE WHEN i=510 THEN today+1 WHEN i>501 THEN today WHEN scenario=1 THEN wk ELSE wk+i+5 END d) days;
     IF scenario=2 THEN UPDATE public.tasks SET task_date=wk,due_date=wk WHERE id=o||'-task'||k||1; END IF;
     SELECT array_agg(id ORDER BY id) INTO expected FROM public.tasks WHERE organization_id=o AND education_level=l AND task_date BETWEEN wk AND wk+6;
     IF cardinality(expected) IS DISTINCT FROM (CASE WHEN scenario=1 THEN 501 ELSE 1 END) THEN RAISE EXCEPTION 'fixture'; END IF;
     SET LOCAL ROLE service_role;
     before_summary:=public.education_student_progress_snapshot(o,o||'-u1'||k,l)->'progress';
     IF before_summary#>>'{overall,total}' IS DISTINCT FROM '509' OR before_summary#>>'{overall,approved}' IS DISTINCT FROM '502' THEN RAISE EXCEPTION 'summary %',before_summary; END IF;
     FOR panel IN 1..2 LOOP
      got:=ARRAY[]::text[];
      FOR offset_n IN 0..(cardinality(expected)-1) BY 500 LOOP
       IF panel=1 THEN j:=public.education_teacher_weekly_page(o,a,l,o||'-p1'||k,wk,offset_n/500);
       ELSE j:=public.education_student_weekly_page(o,o||'-u1'||k,l,wk,offset_n/500); END IF;
       IF (j->>'taskCount')::int IS DISTINCT FROM cardinality(expected) OR jsonb_array_length(j->'tasks') IS DISTINCT FROM least(500,cardinality(expected)-offset_n) THEN RAISE EXCEPTION 'Page % % % %',l,panel,scenario,j->>'taskCount'; END IF;
       got:=got||ARRAY(SELECT v->>'id' FROM jsonb_array_elements(j->'tasks') v);
      END LOOP;
      IF got IS DISTINCT FROM expected THEN RAISE EXCEPTION 'ID mismatch % % %',l,panel,scenario; END IF;
     END LOOP;
     IF before_summary IS DISTINCT FROM (public.education_student_progress_snapshot(o,o||'-u1'||k,l)->'progress') THEN RAISE EXCEPTION 'Summary changed'; END IF;
     RESET ROLE;
     RAISE SQLSTATE 'ZX122';
    EXCEPTION WHEN SQLSTATE 'ZX122' THEN NULL; END;
   END LOOP;
  END LOOP;
  RAISE SQLSTATE 'ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
END $test$;
