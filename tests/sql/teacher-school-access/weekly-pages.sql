BEGIN;
DO $test$
DECLARE o text:='edu-lifecycle-'||gen_random_uuid(); a text:=o||'-admin'; lim text:=o||'-limited'; u text:=o||'-student'; t text:=o||'-teacher'; l public.education_level:='MIDDLE_SCHOOL'; h public.education_level:='HIGH_SCHOOL';
 sm text:=o||'-mid'; sh text:=o||'-high'; cm text:=o||'-class-m'; ch text:=o||'-class-h'; tm text:=o||'-teacher-m'; subm text:=o||'-sub-m'; subh text:=o||'-sub-h'; book text:=o||'-book';
 today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date; monday date:=today-(extract(isodow FROM today)::int-1); j jsonb; first_page jsonb; last_page jsonb; student_rows jsonb; teacher_rows jsonb;
BEGIN

  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic Lifecycle',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Admin','ADMIN'),(lim,o,lim||'@example.invalid','Limited','ADMIN'),(u,o,u||'@example.invalid','Pupil','STUDENT'),(t,o,t||'@example.invalid','Teacher','TEACHER');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,a,l),(o,a,h),(o,lim,l),(o,u,l) ON CONFLICT DO NOTHING;

  INSERT INTO public.subjects(id,organization_id,education_level,name,code) VALUES(subm,o,l,'Math','MAT'),(subh,o,h,'Math','MAT');
  INSERT INTO public.classes(id,organization_id,education_level,name,grade_level,academic_year) VALUES(cm,o,l,'8-A',8,'2026-2027'),(ch,o,h,'9-A',9,'2026-2027');
  INSERT INTO public.students(id,organization_id,education_level,user_id,class_id,student_number) VALUES(sm,o,l,u,cm,'12');
  INSERT INTO public.teachers(id,organization_id,education_level,user_id,branch_subject_id) VALUES(tm,o,l,t,subm);
  INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id) VALUES(o||'-tc',o,l,tm,cm,subm);
  INSERT INTO public.teacher_student_relations(id,organization_id,education_level,teacher_id,student_id,relation_type) VALUES(o||'-ts',o,l,tm,sm,'PRIVATE_TUTOR');

  INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,title,task_date,due_date,task_type,status,verification_status,is_completed)
  SELECT o||'-old'||i,o,l,sm,tm,subm,'History',d,d,'FREE_TASK','COMPLETED','VERIFIED',true
  FROM (SELECT i,CASE WHEN i=1 THEN monday-21 WHEN i<=502 THEN monday-14 ELSE monday END AS d FROM generate_series(1,510) i) x;
  SET LOCAL ROLE service_role;
  j:=public.education_student_progress_snapshot(o,u,l);
  IF jsonb_array_length(j->'tasks')<>500 OR j#>>'{progress,overall,approved}' IS DISTINCT FROM '510' THEN RAISE EXCEPTION 'summary'; END IF;
  FOR i IN 2..3 LOOP
    first_page:=public.education_teacher_weekly_preview(o,t,l,sm,monday-7*i);
    last_page:=public.education_teacher_weekly_page(o,t,l,sm,monday-7*i,1);
    teacher_rows:=(first_page->'tasks')||(last_page->'tasks');
    student_rows:=(public.education_student_weekly_page(o,u,l,monday-7*i,0)->'tasks')||
                  (public.education_student_weekly_page(o,u,l,monday-7*i,1)->'tasks');
    IF jsonb_array_length(student_rows) IS DISTINCT FROM (CASE WHEN i=2 THEN 501 ELSE 1 END)
      OR (SELECT count(DISTINCT row_data->>'id') FROM jsonb_array_elements(student_rows) row_data)<>jsonb_array_length(student_rows)
      OR jsonb_path_query_array(student_rows,'$[*].id') IS DISTINCT FROM jsonb_path_query_array(teacher_rows,'$[*].id')
    THEN RAISE EXCEPTION 'weekly page mismatch'; END IF;
  END LOOP;
  BEGIN
    PERFORM public.education_student_weekly_page(o,u,h,monday,0);
    RAISE EXCEPTION 'wrong level';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.education_teacher_weekly_page(o,t,l,sh,monday,1);
    RAISE EXCEPTION 'wrong student';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
END $test$;
ROLLBACK;
