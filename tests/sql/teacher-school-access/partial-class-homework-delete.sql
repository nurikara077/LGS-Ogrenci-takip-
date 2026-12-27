-- 111. Staging only. All fixtures roll back.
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
  level public.education_level; grade integer; item record; submitted integer;
  target jsonb;
  input jsonb;
  list jsonb;
  result jsonb; seed_id text; wanted text[]; saved jsonb; stale jsonb;
BEGIN
  IF has_function_privilege('anon', 'public.education_teacher_assignment_create(text,text,public.education_level,jsonb)', 'execute')
    OR has_function_privilege('authenticated', 'public.education_teacher_assignment_options(text,text,public.education_level,jsonb)', 'execute') THEN
    RAISE EXCEPTION 'Class topic RPCs must be server-only';
  END IF;

  FOREACH level IN ARRAY ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[] LOOP
  grade:=CASE WHEN level='MIDDLE_SCHOOL' THEN 8 ELSE 10 END;
  BEGIN
    INSERT INTO public.organizations(id,name,code) VALUES(org,'Synthetic class topic homework',org);
    INSERT INTO public.users(id,organization_id,email,display_name,role,is_active)
      VALUES(actor,org,actor||'@example.invalid','Teacher','TEACHER',true),
            (pupil,org,pupil||'@example.invalid','Pupil','STUDENT',true);
    INSERT INTO public.subjects(id,organization_id,education_level,name,code,is_active) VALUES(subject,org,level,'Math','m',true);
    INSERT INTO public.classes(id,organization_id,education_level,name,grade_level,academic_year,is_active) VALUES(class,org,level,'Class',grade,'2026-2027',true);
    INSERT INTO public.teachers(id,organization_id,education_level,user_id,branch_subject_id,is_active) VALUES(profile,org,level,actor,subject,true);
    INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id,is_active)
      VALUES(org||'-relation',org,level,profile,class,subject,true);
    INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(org,pupil,level) ON CONFLICT DO NOTHING;
    INSERT INTO public.students(id,organization_id,education_level,user_id,class_id,is_active) VALUES(student,org,level,pupil,class,true);
    INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page,is_archived,is_deleted)
      VALUES(book,org,level,grade,subject,'Book',50,1,50,false,false);
    INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by,is_active)
      VALUES(org||'-assignment',org,level,class,book,actor,true);
    INSERT INTO public.resource_topics(id,organization_id,education_level,resource_id,name,start_page,end_page)
      VALUES(open_topic,org,level,book,'Same topic name',1,10),(prior_topic,org,level,book,'Same topic name',11,20);
    INSERT INTO public.resource_tests(id,organization_id,education_level,resource_id,resource_topic_id,test_number,question_count,state,evidence_ref)
      VALUES(first_test,org,level,book,open_topic,1,12,'PUBLISHED','Synthetic source'),
            (second_test,org,level,book,open_topic,2,10,'PUBLISHED','Synthetic source'),
            (incoming_test,org,level,book,open_topic,3,10,'DRAFT','Synthetic source');

    INSERT INTO public.users(id,organization_id,email,display_name,role,is_active) VALUES(pupil||'2',org,pupil||'2@example.invalid','Second','STUDENT',true);
    INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(org,pupil||'2',level) ON CONFLICT DO NOTHING;
    INSERT INTO public.students(id,organization_id,education_level,user_id,class_id,is_active) VALUES(student||'2',org,level,pupil||'2',class,true);
    INSERT INTO public.users(id,organization_id,email,display_name,role,is_active) VALUES(pupil||'3',org,pupil||'3@example.invalid','Second','STUDENT',true);
    INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(org,pupil||'3',level) ON CONFLICT DO NOTHING;
    INSERT INTO public.students(id,organization_id,education_level,user_id,class_id,is_active) VALUES(student||'3',org,level,pupil||'3',class,true);
    INSERT INTO public.users(id,organization_id,email,display_name,role,is_active) VALUES(pupil||'4',org,pupil||'4@example.invalid','Second','STUDENT',true);
    INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(org,pupil||'4',level) ON CONFLICT DO NOTHING;
    INSERT INTO public.students(id,organization_id,education_level,user_id,class_id,is_active) VALUES(student||'4',org,level,pupil||'4',class,true);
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

input:=input||jsonb_build_object('selectionMode','ALL','studentIds',jsonb_build_array(student,student||'2',student||'3',student||'4'));
result:=public.education_teacher_assignment_create(org,actor,level,input);
IF result->>'createdCount' IS DISTINCT FROM '4' THEN RAISE EXCEPTION 'setup'; END IF;
RESET ROLE;
SELECT id INTO seed_id FROM public.tasks WHERE organization_id=org AND student_id=student||'3';
FOR scenario IN 1..3 LOOP
 BEGIN
 SET LOCAL ROLE service_role;
 stale:=public.education_teacher_homework_management(org,actor,level,seed_id);
 RESET ROLE;
 FOR i IN 1..2 LOOP
 CONTINUE WHEN (scenario=1 AND i=2) OR (scenario=3 AND i=1);
 submitted:=0;
 FOR item IN SELECT tt.* FROM public.task_tests tt WHERE tt.organization_id=org AND tt.education_level=level
   AND tt.student_id=CASE WHEN i=1 THEN student ELSE student||'2' END
   AND (i=1 OR tt.resource_test_id=first_test) ORDER BY tt.sort_order LOOP
   PERFORM public.education_student_portal_write(org,CASE WHEN i=1 THEN pupil ELSE pupil||'2' END,level,
     jsonb_build_object('requestId',gen_random_uuid(),'operation','TEST','questions',0,'taskId',item.task_id,'minutes',5,
       'entry',jsonb_build_object('taskTestId',item.id,'expectedRevision',0,'correct',item.question_count,'incorrect',0,'blank',0)));
   submitted:=submitted+1;
 END LOOP;
 IF submitted <> (CASE WHEN i=1 THEN 2 ELSE 1 END) THEN RAISE EXCEPTION 'Unexpected test count'; END IF;
 END LOOP;
 wanted:=CASE scenario WHEN 1 THEN ARRAY[student||'2',student||'3',student||'4'] WHEN 2 THEN ARRAY[student||'3',student||'4'] ELSE ARRAY[student,student||'3',student||'4'] END;
 saved:=(SELECT jsonb_build_array(
 (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.tasks t WHERE t.organization_id=org AND NOT t.student_id=ANY(wanted)),
 (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM public.study_records r WHERE r.organization_id=org),
 (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.task_test_id) FROM public.student_test_progress p WHERE p.organization_id=org)));
 SELECT id INTO seed_id FROM public.tasks WHERE organization_id=org AND NOT student_id=ANY(wanted) ORDER BY student_id LIMIT 1;
 SET LOCAL ROLE service_role;
 BEGIN
 PERFORM public.education_teacher_homework_manage(org,actor,level,jsonb_build_object('operation','DELETE','taskId',stale->>'id','token',stale->>'token'));
 RAISE EXCEPTION 'Stale approval accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 list:=public.education_teacher_homework_management(org,actor,level,seed_id);
 IF list->>'canEdit' IS DISTINCT FROM 'false' OR list->>'canDelete' IS DISTINCT FROM 'true' OR (list->>'groupCount')::int IS DISTINCT FROM cardinality(wanted) THEN RAISE EXCEPTION 'Preview %',scenario; END IF;
 result:=public.education_teacher_homework_manage(org,actor,level,jsonb_build_object('operation','DELETE','taskId',seed_id,'token',list->>'token'));
 IF (result->>'affectedCount')::int IS DISTINCT FROM cardinality(wanted) THEN RAISE EXCEPTION 'Delete count'; END IF;
 RESET ROLE;
 IF saved IS DISTINCT FROM (SELECT jsonb_build_array(
 (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.tasks t WHERE t.organization_id=org AND NOT t.student_id=ANY(wanted)),
 (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM public.study_records r WHERE r.organization_id=org),
 (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.task_test_id) FROM public.student_test_progress p WHERE p.organization_id=org))) OR (SELECT array_agg(student_id ORDER BY student_id) FROM public.tasks WHERE organization_id=org AND is_deleted) IS DISTINCT FROM wanted THEN RAISE EXCEPTION 'Protected rows changed %',scenario; END IF;
 SET LOCAL ROLE service_role;
 list:=public.education_teacher_assignment_options(org,actor,level,jsonb_build_object('target',target,'resourceId',book))->'classTopics';
 IF NOT EXISTS(SELECT FROM jsonb_array_elements(list) t WHERE t->>'id'=open_topic AND t->>'assigned'='false' AND jsonb_array_length(t->'tests')=2 AND NOT EXISTS (SELECT FROM jsonb_array_elements(t->'tests') j WHERE j->'missingStudentIds' IS DISTINCT FROM to_jsonb(wanted))) THEN RAISE EXCEPTION 'Reopened scope %',scenario; END IF;
 result:=public.education_teacher_assignment_create(org,actor,level,input||jsonb_build_object('requestId',gen_random_uuid()));
 IF (SELECT array_agg(v->>'studentId' ORDER BY v->>'studentId') FROM jsonb_array_elements(result->'taskRefs') v) IS DISTINCT FROM wanted THEN RAISE EXCEPTION 'Wrong recipients %',scenario; END IF;
 list:=public.education_teacher_assignment_options(org,actor,level,jsonb_build_object('target',target,'resourceId',book))->'classTopics';
IF NOT EXISTS (SELECT FROM jsonb_array_elements(list) t WHERE t->>'id'=open_topic AND t->>'assigned'='true' AND jsonb_array_length(t->'tests')=2 AND NOT EXISTS(SELECT FROM jsonb_array_elements(t->'tests') j WHERE j->>'remaining' IS DISTINCT FROM '0')) THEN RAISE EXCEPTION 'Topic still open'; END IF;

 BEGIN
 PERFORM public.education_teacher_assignment_create(org,actor,level,input||jsonb_build_object('requestId',gen_random_uuid()));
 RAISE EXCEPTION 'Duplicate was accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 RESET ROLE;
 IF saved IS DISTINCT FROM (SELECT jsonb_build_array(
 (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.tasks t WHERE t.organization_id=org AND NOT t.student_id=ANY(wanted)),
 (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM public.study_records r WHERE r.organization_id=org),
 (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.task_test_id) FROM public.student_test_progress p WHERE p.organization_id=org))) OR (SELECT count(*) FROM public.tasks WHERE organization_id=org AND NOT is_deleted)<>4 THEN RAISE EXCEPTION 'Progress changed %',scenario; END IF;
 RAISE SQLSTATE 'ZX111';
 EXCEPTION WHEN SQLSTATE 'ZX111' THEN NULL; END;
END LOOP;
RAISE SQLSTATE 'ZX001';
EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
END LOOP;
END $test$;
