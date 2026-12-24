BEGIN;
DO $test$
DECLARE o text:='edu-lifecycle-'||gen_random_uuid(); a text:=o||'-admin'; lim text:=o||'-limited'; u text:=o||'-student'; t text:=o||'-teacher'; l public.education_level:='MIDDLE_SCHOOL'; h public.education_level:='HIGH_SCHOOL';
 sm text:=o||'-mid'; sh text:=o||'-high'; cm text:=o||'-class-m'; ch text:=o||'-class-h'; tm text:=o||'-teacher-m'; subm text:=o||'-sub-m'; subh text:=o||'-sub-h'; book text:=o||'-book';
 today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date; monday date:=today-(extract(isodow FROM today)::int-1); j jsonb;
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
  SET LOCAL ROLE service_role;
  j:=public.education_student_progress_snapshot(o,u,l);
  IF j#>>'{progress,overall,total}' IS DISTINCT FROM '0' OR j#>>'{progress,weekly,total}' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'empty'; END IF;
  BEGIN
    PERFORM public.education_student_progress_snapshot(o,u,h);
    RAISE EXCEPTION 'wrong level';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.education_student_progress_snapshot(o,t,l);
    RAISE EXCEPTION 'wrong account';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,title,task_date,due_date,task_type,status,verification_status,is_completed)
    SELECT o||'-old'||i,o,l,sm,tm,subm,'History',monday-14,monday-8,'FREE_TASK','COMPLETED','VERIFIED',true FROM generate_series(1,501) i;
  INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,title,task_date,due_date,task_type,status,verification_status,is_completed,is_deleted,start_page,end_page,control_date)
    SELECT o||'-case'||n,o,l,sm,tm,subm,'Fixture',begins,due,CASE WHEN pages IS NULL THEN 'FREE_TASK' ELSE 'PAGE_TARGET' END,
      CASE WHEN submitted THEN 'COMPLETED' ELSE 'PLANNED' END,v,submitted,deleted,CASE WHEN pages IS NOT NULL THEN 1 END,pages,review
    FROM (VALUES
      (1,today,today,'VERIFIED',true,false,NULL::int,NULL::date),
      (2,today,today,'PENDING',true,false,NULL,NULL),
      (3,today,today,'PENDING',false,false,NULL,NULL),
      (4,today+1,today+1,'PENDING',false,false,NULL,NULL),
      (5,today,today,'PENDING',false,true,NULL,NULL),
      (6,monday-1,monday+2,'PENDING',false,false,15,NULL),
      (7,monday-1,monday,'PENDING',false,false,12,monday),
      (8,monday-1,monday+2,'PENDING',false,false,2,NULL),
      (9,monday-1,monday,'PENDING',false,false,12,monday+1),
      (10,monday-7,monday-5,'REJECTED',false,false,NULL,NULL)
    ) x(n,begins,due,v,submitted,deleted,pages,review);
  SET LOCAL ROLE service_role;
  j:=public.education_student_progress_snapshot(o,u,l);
  IF jsonb_array_length(j->'tasks')<>500 OR (j->>'taskCount')::int<>510 OR
     j#>>'{progress,overall,total}' IS DISTINCT FROM '509' OR j#>>'{progress,overall,approved}' IS DISTINCT FROM '502' OR
     j#>>'{progress,overall,review}' IS DISTINCT FROM '1' OR (j#>>'{progress,overall,overdue}')::int<1 OR
     j#>>'{progress,weekly,total}' IS DISTINCT FROM '5' OR j#>>'{progress,weekly,approved}' IS DISTINCT FROM '1' OR
     j#>>'{progress,weekly,review}' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'counts %',j->'progress'; END IF;
  IF j-'progress' IS DISTINCT FROM public.education_student_portal_snapshot(o,u,l) THEN RAISE EXCEPTION 'original snapshot changed'; END IF;
  RESET ROLE;
END $test$;
ROLLBACK;
