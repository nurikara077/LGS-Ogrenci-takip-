-- 110. Staging only. Synthetic rows are rolled back in the inner block.
DO $test$
DECLARE
  org text := 'topic-homework-' || gen_random_uuid();
  actor text := org || '-teacher-user';
  profile text := org || '-teacher';
  pupil text := org || '-pupil-user';
  student text := org || '-pupil';
  subject text := org || '-subject';
  class text := org || '-class';
  book text := org || '-book';
  open_topic text := book || '-open';
  prior_topic text := book || '-prior';
  bid uuid:=gen_random_uuid();
  today date := CURRENT_DATE;
  level public.education_level := 'MIDDLE_SCHOOL';
  input jsonb;
  list jsonb;
  result jsonb;
BEGIN
  IF has_function_privilege('anon', 'public.education_teacher_assignment_create(text,text,public.education_level,jsonb)', 'execute')
    OR has_function_privilege('authenticated', 'public.education_teacher_assignment_options(text,text,public.education_level,jsonb)', 'execute') THEN
    RAISE EXCEPTION 'Class topic RPCs must be server-only';
  END IF;

  BEGIN
    INSERT INTO public.organizations(id,name,code) VALUES(org,'Synthetic class topic homework',org);
    INSERT INTO public.users(id,organization_id,email,display_name,role,is_active)
      VALUES(actor,org,actor||'@example.invalid','Teacher','TEACHER',true),
            (pupil,org,pupil||'@example.invalid','Pupil','STUDENT',true);
    INSERT INTO public.subjects(id,organization_id,education_level,name,code,is_active) VALUES(subject,org,level,'Math','m',true);
    INSERT INTO public.classes(id,organization_id,education_level,name,grade_level,academic_year,is_active) VALUES(class,org,level,'Class',8,'2026-2027',true);
    INSERT INTO public.teachers(id,organization_id,education_level,user_id,branch_subject_id,is_active) VALUES(profile,org,level,actor,subject,true);
    INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id,is_active)
      VALUES(org||'-relation',org,level,profile,class,subject,true);
    INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(org,pupil,level) ON CONFLICT DO NOTHING;
    INSERT INTO public.students(id,organization_id,education_level,user_id,class_id,is_active) VALUES(student,org,level,pupil,class,true);
    INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page,is_archived,is_deleted)
      VALUES(book,org,level,8,subject,'Book',50,1,50,false,false);
    INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by,is_active)
      VALUES(org||'-assignment',org,level,class,book,actor,true);
    INSERT INTO public.resource_topics(id,organization_id,education_level,resource_id,name,start_page,end_page)
      VALUES(open_topic,org,level,book,'Same topic name',1,10),(prior_topic,org,level,book,'Same topic name',11,20);

    INSERT INTO public.class_task_assignment_requests(organization_id,education_level,idempotency_key,request_hash,response)
    VALUES(org,level,org||'-batch','synthetic',jsonb_build_object('tasks',(select jsonb_agg(jsonb_build_object('id',org||'-task'||i)) from generate_series(1,4) i)));
    FOR i IN 1..4 LOOP
      INSERT INTO public.users(id,organization_id,email,display_name,role,is_active)
        VALUES(pupil||i,org,pupil||i||'@example.invalid','Pupil','STUDENT',true);
      INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(org,pupil||i,level) ON CONFLICT DO NOTHING;
      INSERT INTO public.students(id,organization_id,education_level,user_id,class_id,is_active)
        VALUES(student||i,org,level,pupil||i,CASE WHEN i<>4 THEN class END,true);
    END LOOP;
    INSERT INTO public.class_task_assignment_batches(id,organization_id,education_level,idempotency_key,request_hash,class_id,teacher_id,subject_id,assigned_at,roster_snapshot,assignment_snapshot)
    VALUES(bid,org,level,org||'-batch','synthetic',class,profile,subject,clock_timestamp(),'[]',jsonb_build_array(jsonb_build_object('resourceId',book,'resourceTopicId',open_topic)));
    FOR i IN 1..4 LOOP
      INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,resource_id,resource_topic_id,task_type,task_date,due_date,status,start_page,end_page,class_assignment_batch_id,assignment_kind,is_completed)
        VALUES(org||'-task'||i,org,level,student||i,profile,subject,book,open_topic,'TOPIC_TARGET',today,today+2,case when i=3 then 'COMPLETED' else 'PLANNED' end,1,10,bid,'CLASS',i=3);
    END LOOP;
    SET LOCAL ROLE service_role;
    list:=public.education_teacher_homework_management(org,actor,level,org||'-task3');
    IF list->>'canDelete' IS DISTINCT FROM 'true' OR list->>'groupCount' IS DISTINCT FROM '2' OR list->>'canEdit' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Scope incorrect % %',list->>'groupCount',list->>'lockReason'; END IF;
    input:=jsonb_build_object('operation','DELETE','taskId',list->>'id','token',list->>'token');
    BEGIN
      PERFORM public.education_teacher_homework_manage(org,actor,level,input||jsonb_build_object('token','stale'));
      RAISE EXCEPTION 'Stale accepted';
    EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
    result:=public.education_teacher_homework_manage(org,actor,level,input);
    RESET ROLE;
    IF result->>'affectedCount' IS DISTINCT FROM '2' OR (select array_agg(id order by id) from public.tasks where organization_id=org and is_deleted) IS DISTINCT FROM ARRAY[org||'-task1',org||'-task2'] THEN RAISE EXCEPTION 'Invalid delete';END IF;
    RAISE SQLSTATE 'ZX001';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
END
$test$;
