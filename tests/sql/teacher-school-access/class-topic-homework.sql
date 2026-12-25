-- 067. Use a disposable portal database. For high school set level to HIGH_SCHOOL and both grade values to 10.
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
  first_test uuid := gen_random_uuid();
  second_test uuid := gen_random_uuid();
  incoming_test uuid := gen_random_uuid();
  today date := CURRENT_DATE;
  level public.education_level := 'MIDDLE_SCHOOL';
  target jsonb;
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
    INSERT INTO public.resource_tests(id,organization_id,education_level,resource_id,resource_topic_id,test_number,question_count,state,evidence_ref)
      VALUES(first_test,org,level,book,open_topic,1,12,'PUBLISHED','Synthetic source'),
            (second_test,org,level,book,open_topic,2,10,'PUBLISHED','Synthetic source'),
            (incoming_test,org,level,book,open_topic,3,10,'DRAFT','Synthetic source');

    INSERT INTO public.class_task_assignment_requests(organization_id,education_level,idempotency_key,request_hash,response)
      VALUES(org,level,org||'-prior','synthetic','{}');
    INSERT INTO public.class_task_assignment_batches(id,organization_id,education_level,idempotency_key,request_hash,class_id,teacher_id,subject_id,assigned_at,roster_snapshot,assignment_snapshot)
      VALUES(gen_random_uuid(),org,level,org||'-prior','synthetic',class,profile,subject,now(),'[]',
        jsonb_build_array(jsonb_build_object('resourceId',book,'resourceTopicId',prior_topic)));

    SET LOCAL ROLE service_role;
    target := jsonb_build_object('recipientType','CLASS','recipientId',class,'teacherId',profile,'subjectId',subject);
    list := public.education_teacher_assignment_options(org,actor,level,jsonb_build_object('target',target,'resourceId',book))->'classTopics';
    IF jsonb_array_length(list) IS DISTINCT FROM 2 OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(list) t WHERE t->>'id'=prior_topic AND t->>'assigned'='false'
    ) OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(list) t WHERE t->>'id'=open_topic AND t->>'assigned'='false' AND jsonb_array_length(t->'tests')=2
    ) THEN RAISE EXCEPTION 'Topic history or published-test options are incorrect'; END IF;

    input := jsonb_build_object(
      'target',target,'studentIds',jsonb_build_array(student),'requestId',gen_random_uuid(),'resourceId',book,
      'taskType','TEST_TARGET','topicId',open_topic,'title',NULL,'taskDate',today,'dueDate',today+2,'controlDate',today+3,
      'targetQuestions',NULL,'targetMinutes',NULL,'startPage',NULL,'endPage',NULL,'testSelections',
      jsonb_build_array(jsonb_build_object('resourceTestId',second_test,'expectedRevision',1),
        jsonb_build_object('resourceTestId',first_test,'expectedRevision',1))
    );
    input:=jsonb_set(input,'{testSelections}',jsonb_build_array(input->'testSelections'->0));
    result:=public.education_teacher_assignment_create(org,actor,level,input);
    IF result->>'createdCount' IS DISTINCT FROM '1' OR public.education_teacher_assignment_create(org,actor,level,input)->>'replayed' IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Partial or replay failed';
    END IF;
    BEGIN
      PERFORM public.education_teacher_assignment_create(org,actor,level,input||jsonb_build_object('requestId',gen_random_uuid()));
      RAISE EXCEPTION 'Duplicate accepted';
    EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
    END;
    RESET ROLE;
    INSERT INTO public.users(id,organization_id,email,display_name,role,is_active) VALUES(pupil||'2',org,pupil||'2@example.invalid','Second','STUDENT',true);
    INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(org,pupil||'2',level) ON CONFLICT DO NOTHING;
    INSERT INTO public.students(id,organization_id,education_level,user_id,class_id,is_active) VALUES(student||'2',org,level,pupil||'2',class,true);
    SET LOCAL ROLE service_role;
    input:=input||jsonb_build_object('requestId',gen_random_uuid(),'studentIds',jsonb_build_array(student,student||'2'),
      'testSelections',(input->'testSelections')||jsonb_build_array(jsonb_build_object('resourceTestId',first_test,'expectedRevision',1)));
    result:=public.education_teacher_assignment_create(org,actor,level,input);
    IF result->>'createdCount' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'Grouping failed'; END IF;
    list:=public.education_teacher_assignment_options(org,actor,level,jsonb_build_object('target',target,'resourceId',book))->'classTopics';
    IF NOT EXISTS (SELECT FROM jsonb_array_elements(list) t WHERE t->>'id'=open_topic AND t->>'assigned'='true') THEN RAISE EXCEPTION 'Not closed'; END IF;
    RESET ROLE;
    IF (SELECT count(*) FROM public.task_tests WHERE organization_id=org)<>4 OR
      (SELECT count(DISTINCT (student_id,resource_test_id)) FROM public.task_tests WHERE organization_id=org)<>4 THEN RAISE EXCEPTION 'Test duplicated'; END IF;
    UPDATE public.resource_tests SET state='PUBLISHED' WHERE id=incoming_test;
    SET LOCAL ROLE service_role;
    list:=public.education_teacher_assignment_options(org,actor,level,jsonb_build_object('target',target,'resourceId',book))->'classTopics';
    IF NOT EXISTS (SELECT FROM jsonb_array_elements(list) t WHERE t->>'id'=open_topic AND t->>'assigned'='false' AND t#>>'{tests,2,remaining}'='2') THEN RAISE EXCEPTION 'New test unavailable'; END IF;
    -- 109. Exercise a strict subset and an ALL retry. Roll back this branch
    -- before the independent assignment checks below.
    BEGIN
      input:=input||jsonb_build_object('requestId',gen_random_uuid(),'selectionMode','SELECTED',
        'studentIds',jsonb_build_array(student),'testSelections',jsonb_build_array(
        jsonb_build_object('resourceTestId',incoming_test,'expectedRevision',
         (SELECT (t#>>'{tests,2,revision}')::int FROM jsonb_array_elements(list) t WHERE t->>'id'=open_topic))));
      BEGIN
        PERFORM public.education_teacher_assignment_create(org,actor,level,input||jsonb_build_object(
          'requestId',gen_random_uuid(),'studentIds',jsonb_build_array('unrelated')));
        RAISE EXCEPTION 'Out-of-scope student accepted';
      EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
      END;
      result:=public.education_teacher_assignment_create(org,actor,level,input);
      IF result#>>'{taskRefs,0,studentId}' IS DISTINCT FROM student OR result->>'createdCount' IS DISTINCT FROM '1'
      THEN RAISE EXCEPTION 'Selection not respected'; END IF;
      list:=public.education_teacher_assignment_options(org,actor,level,jsonb_build_object('target',target,'resourceId',book))->'classTopics';
      IF NOT EXISTS (SELECT FROM jsonb_array_elements(list) t WHERE t->>'id'=open_topic
        AND t#>'{tests,2,missingStudentIds}'=jsonb_build_array(student||'2')) THEN RAISE EXCEPTION 'Wrong remaining students'; END IF;
      result:=public.education_teacher_assignment_create(org,actor,level,input||jsonb_build_object(
        'selectionMode','ALL','requestId',gen_random_uuid(),'studentIds',jsonb_build_array(student,student||'2')));
      IF result#>>'{taskRefs,0,studentId}' IS DISTINCT FROM student||'2' OR result->>'createdCount' IS DISTINCT FROM '1'
      THEN RAISE EXCEPTION 'ALL repeated a covered test'; END IF;
      list:=public.education_teacher_assignment_options(org,actor,level,jsonb_build_object('target',target,'resourceId',book))->'classTopics';
      IF NOT EXISTS (SELECT FROM jsonb_array_elements(list) t WHERE t->>'id'=open_topic AND t->>'assigned'='true')
      THEN RAISE EXCEPTION 'Completed class not locked'; END IF;
      RAISE SQLSTATE 'ZX109';
    EXCEPTION WHEN SQLSTATE 'ZX109' THEN NULL;
    END;
    input:=input-'selectionMode';
    -- A new published test is available individually even after the class received the others.
    target:=target||jsonb_build_object('recipientType','STUDENT','recipientId',student);
    list:=public.education_teacher_assignment_options(org,actor,level,jsonb_build_object('target',target,'resourceId',book))->'classTopics';
    IF NOT EXISTS (SELECT FROM jsonb_array_elements(list) t WHERE t->>'id'=open_topic AND t#>>'{tests,2,remaining}'='1' AND t#>>'{tests,0,remaining}'='0') THEN RAISE EXCEPTION 'Individual coverage'; END IF;
    input:=input||jsonb_build_object('target',target,'requestId',gen_random_uuid(),'studentIds',jsonb_build_array(student),
      'testSelections',jsonb_build_array(jsonb_build_object('resourceTestId',incoming_test,'expectedRevision',
        (SELECT (t#>>'{tests,2,revision}')::int FROM jsonb_array_elements(list) t WHERE t->>'id'=open_topic))));
    BEGIN
      PERFORM public.education_teacher_assignment_create(org,actor,level,input||jsonb_build_object('controlDate',today));
      RAISE EXCEPTION 'Early control accepted';
    EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
    END;
    result:=public.education_teacher_assignment_create(org,actor,level,input);
    IF result->>'createdCount' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Individual write'; END IF;
    IF public.education_teacher_assignment_create(org,actor,level,input)->>'replayed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Individual replay'; END IF;
    BEGIN
      PERFORM public.education_teacher_assignment_create(org,actor,level,input||jsonb_build_object('requestId',gen_random_uuid()));
      RAISE EXCEPTION 'Individual duplicate';
    EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
    END;
    target:=target||jsonb_build_object('recipientType','CLASS','recipientId',class);
    result:=public.education_teacher_assignment_create(org,actor,level,input||jsonb_build_object('target',target,'requestId',gen_random_uuid(),'studentIds',jsonb_build_array(student,student||'2')));
    IF result->>'createdCount' IS DISTINCT FROM '1' OR result#>>'{taskRefs,0,studentId}' IS DISTINCT FROM student||'2' THEN RAISE EXCEPTION 'Class duplicate'; END IF;
    RESET ROLE;
    IF (SELECT count(*) FROM public.tasks WHERE organization_id=org AND control_date=today+3)<>5 THEN RAISE EXCEPTION 'Control day missing'; END IF;
    RAISE SQLSTATE 'ZX001';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
END
$test$;
