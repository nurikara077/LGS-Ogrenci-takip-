DO $test$
DECLARE
 o text:='edu-exam-'||gen_random_uuid()::text; a text:=o||'-actor'; l public.education_level;
 k text; c text; b text; t text; s text; r uuid; p jsonb; j jsonb; target jsonb; ids jsonb; page_id text; test_id text; simple_id text; manage jsonb; tok text; test_item uuid; today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date; monday date:=date_trunc('week',today)::date; key uuid; admin_id text:=o||'-admin'; import_id uuid; sample jsonb;
BEGIN
 IF has_function_privilege('anon','public.education_teacher_exam_preview(text,text,public.education_level,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.education_teacher_exam_preview(text,text,public.education_level,text)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.education_teacher_exam_preview(text,text,public.education_level,text)','EXECUTE') THEN RAISE EXCEPTION 'Invalid management grants'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic assignments',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Teacher','TEACHER');
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(admin_id,o,admin_id||'@example.invalid','Admin','ADMIN');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,admin_id,'HIGH_SCHOOL') ON CONFLICT DO NOTHING;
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
   INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page)
     VALUES(b,o,l,CASE WHEN k='m' THEN 8 ELSE 9 END,s,'Book '||k,50,1,50),
       (b||'-unassigned',o,l,CASE WHEN k='m' THEN 8 ELSE 9 END,s,'Hidden book',50,1,50);
   INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by)
      VALUES(o||'-cra'||k,o,l,c,b,a);
   INSERT INTO public.resource_topics(id,organization_id,education_level,resource_id,name,start_page,end_page,sort_order)
      VALUES(o||'-topic'||k,o,l,b,'Topic',1,50,1);
   INSERT INTO public.resource_tests(id,organization_id,education_level,resource_id,resource_topic_id,test_number,question_count,revision,state,evidence_ref)
      VALUES(r,o,l,b,o||'-topic'||k,1,12,1,'PUBLISHED','synthetic fixture');
   IF l='MIDDLE_SCHOOL' THEN
     import_id:=gen_random_uuid();
     INSERT INTO public.exam_result_imports(id,organization_id,education_level,title,exam_date,pdf_path,pdf_sha256,created_by)
      VALUES(import_id,o,l,'Synthetic LGS',today,import_id::text||'.pdf',repeat('a',64),admin_id);
     INSERT INTO public.student_exam_results(organization_id,education_level,student_id,import_id,title,exam_date,subject_scores,created_by)
      VALUES(o,l,o||'-p1'||k,import_id,'Synthetic LGS',today,jsonb_build_array(jsonb_build_object('subject_id',s,'subject_name','Matematik','correct',12,'incorrect',3,'question_count',20)),admin_id);
     j:=public.education_teacher_exam_preview(o,a,l,o||'-p1'||k);
     IF j->>'resultCount'<>'1' OR j->'results'->0->>'examType'<>'LGS' OR j->'results'->0->'scores'->0->>'correct'<>'12' THEN RAISE EXCEPTION 'LGS scope %',j; END IF;
   ELSE
     j:=public.education_admin_yks_students(o,admin_id);
     IF j->>'studentCount'<>'2' THEN RAISE EXCEPTION 'Admin roster %',j; END IF;
     key:=gen_random_uuid();
     sample:=jsonb_build_object('requestId',key,'examType','AYT','title','Synthetic AYT','examDate',today,
      'rows',jsonb_build_array(jsonb_build_object('studentId',o||'-p1'||k,'expectedName','Pupil 1','expectedNumber',NULL,
        'scores',jsonb_build_array(jsonb_build_object('section','MATH','correct',20,'incorrect',4),jsonb_build_object('section','SCIENCE','correct',25,'incorrect',4)))));
     BEGIN PERFORM public.education_admin_yks_create(o,a,sample);
       RAISE EXCEPTION 'Teacher write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
     BEGIN PERFORM public.education_admin_yks_create(o,admin_id,jsonb_set(sample,'{rows,0,studentId}',to_jsonb(o||'-p1m')));
       RAISE EXCEPTION 'Middle school YKS accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
     BEGIN PERFORM public.education_admin_yks_create(o,admin_id,jsonb_set(sample,'{rows,0,scores,0,correct}','50'::jsonb));
       RAISE EXCEPTION 'Invalid score accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
     BEGIN
       PERFORM public.education_admin_yks_create(o,admin_id,sample||jsonb_build_object('rows',
         (sample->'rows')||jsonb_build_array(jsonb_set(jsonb_set(sample->'rows'->0,'{studentId}',to_jsonb(o||'-p2h')),'{expectedName}',to_jsonb('WRONG NAME'::text)))));
       RAISE EXCEPTION 'Partial batch accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
     IF EXISTS(SELECT 1 FROM education_private.yks_exam_results WHERE organization_id=o)
       OR EXISTS(SELECT 1 FROM education_private.yks_import_receipts WHERE organization_id=o) THEN RAISE EXCEPTION 'Partial batch survived'; END IF;
     j:=public.education_admin_yks_create(o,admin_id,sample);
     IF j->>'createdCount'<>'1' OR j->>'replayed'<>'false' THEN RAISE EXCEPTION 'YKS create result %',j; END IF;
     j:=public.education_admin_yks_create(o,admin_id,sample);
     IF j->>'replayed'<>'true' THEN RAISE EXCEPTION 'YKS receipt %',j; END IF;
     BEGIN PERFORM public.education_admin_yks_create(o,admin_id,sample||jsonb_build_object('title','Changed'));
       RAISE EXCEPTION 'Conflicting receipt accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
     j:=public.education_teacher_exam_preview(o,a,l,o||'-p1'||k);
     IF j->>'resultCount'<>'1' OR j->'results'->0->>'examType'<>'AYT' OR j->'results'->0->'scores'->0->>'questionCount'<>'40' THEN RAISE EXCEPTION 'YKS read scope %',j; END IF;
     sample:=jsonb_build_object('id',j->'results'->0->>'id','studentId',o||'-p1'||k,'title','Synthetic AYT','examType','AYT','examDate',today,
      'expected',sample#>'{rows,0,scores}','scores',jsonb_set(sample#>'{rows,0,scores}','{0,correct}','28'));
     BEGIN PERFORM public.education_correct_yks_scores(o,a,sample); RAISE EXCEPTION 'teacher edit'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
     BEGIN PERFORM public.education_correct_yks_scores(o,admin_id,jsonb_set(sample,'{scores,0,correct}','40')); RAISE EXCEPTION 'overflow'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
     PERFORM public.education_correct_yks_scores(o,admin_id,sample);
     BEGIN PERFORM public.education_correct_yks_scores(o,admin_id,sample); RAISE EXCEPTION 'stale update'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
     IF public.education_teacher_exam_preview(o,a,l,o||'-p1'||k)#>>'{results,0,scores,0,correct}' IS DISTINCT FROM '28' THEN RAISE EXCEPTION 'incorrect readback'; END IF;
     IF NOT EXISTS(SELECT FROM public.audit_logs WHERE organization_id=o AND action='YKS_RESULT_CORRECTED') THEN RAISE EXCEPTION 'missing audit'; END IF;
     IF (SELECT count(*) FROM education_private.yks_exam_results WHERE organization_id=o)<>1 THEN RAISE EXCEPTION 'YKS duplicate write'; END IF;
   END IF;
   j:=public.education_teacher_exam_preview(o,a,l,o||'-p2'||k);
   IF j->>'resultCount'<>'0' THEN RAISE EXCEPTION 'Other pupil result leaked'; END IF;
   BEGIN PERFORM public.education_teacher_exam_preview(o,a,CASE WHEN l='MIDDLE_SCHOOL' THEN 'HIGH_SCHOOL' ELSE 'MIDDLE_SCHOOL' END::public.education_level,o||'-p1'||k);
      RAISE EXCEPTION 'Wrong school exam read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   UPDATE public.teacher_class_relations SET is_active=false WHERE id=o||'-rel'||k;
   BEGIN PERFORM public.education_teacher_exam_preview(o,a,l,o||'-p1'||k);
      RAISE EXCEPTION 'Revoked exam read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic exam assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END;
$test$;
