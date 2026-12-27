DO $test$
DECLARE edit jsonb; o text:='edu-analytics-'||gen_random_uuid(); a text:=o||'-admin'; limited text:=o||'-limited'; t text:=o||'-teacher'; m public.education_level:='MIDDLE_SCHOOL'; h public.education_level:='HIGH_SCHOOL';
 cm text:=o||'-8A'; ch text:=o||'-9A'; other text:=o||'-9B'; sm text:=o||'-subject-m'; sh text:=o||'-subject-h'; tm text:=o||'-tm'; th text:=o||'-th';
 p1 text:=o||'-p1'; p2 text:=o||'-p2'; pm text:=o||'-pm'; u1 text:=o||'-u1'; u2 text:=o||'-u2'; um text:=o||'-um'; imp uuid:=gen_random_uuid(); j jsonb; p jsonb;
BEGIN
 IF has_function_privilege('anon','public.education_school_exam_analytics(text,text,public.education_level,jsonb)','execute')
 OR has_function_privilege('authenticated','public.education_school_exam_analytics(text,text,public.education_level,jsonb)','execute')
 OR NOT has_function_privilege('service_role','public.education_school_exam_analytics(text,text,public.education_level,jsonb)','execute') THEN RAISE EXCEPTION 'Analytics grants unsafe'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic exam analytics',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Admin','ADMIN'),(limited,o,limited||'@example.invalid','Limited','ADMIN'),(t,o,t||'@example.invalid','Teacher','TEACHER'),(u1,o,u1||'@example.invalid','Pupil 1','STUDENT'),(u2,o,u2||'@example.invalid','Pupil 2','STUDENT'),(um,o,um||'@example.invalid','Middle pupil','STUDENT');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,a,m),(o,a,h),(o,limited,m),(o,u1,h),(o,u2,h),(o,um,m) ON CONFLICT DO NOTHING;
  INSERT INTO public.subjects(id,organization_id,education_level,name,code) VALUES(sm,o,m,'Math','MAT'),(sh,o,h,'Math','MAT');
  INSERT INTO public.classes(id,organization_id,education_level,name,grade_level,academic_year) VALUES(cm,o,m,'8-A',8,'2026-2027'),(ch,o,h,'9-A',9,'2026-2027'),(other,o,h,'9-B',9,'2026-2027');
  INSERT INTO public.teachers(id,organization_id,education_level,user_id,branch_subject_id) VALUES(tm,o,m,t,sm),(th,o,h,t,sh);
  INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id) VALUES(o||'-rm',o,m,tm,cm,sm),(o||'-rh',o,h,th,ch,sh);
  INSERT INTO public.students(id,organization_id,education_level,user_id,class_id) VALUES(pm,o,m,um,cm),(p1,o,h,u1,ch),(p2,o,h,u2,other);
  INSERT INTO public.exam_result_imports(id,organization_id,education_level,title,exam_date,pdf_path,pdf_sha256,created_by) VALUES(imp,o,m,'LGS fixture','2026-12-01',imp::text||'.pdf',repeat('a',64),a);
  INSERT INTO public.student_exam_results(organization_id,education_level,student_id,import_id,title,exam_date,subject_scores,created_by) VALUES(o,m,pm,imp,'LGS fixture','2026-12-01',jsonb_build_array(jsonb_build_object('subject_id',sm,'subject_name','Matematik','correct',12,'incorrect',3,'question_count',20)),a);
  INSERT INTO education_private.yks_exam_results(organization_id,student_id,exam_type,title,exam_date,scores,created_by,request_key) VALUES
   (o,p1,'AYT','Fixture A','2026-12-01','[{"section":"MATH","correct":20,"incorrect":4}]',a,gen_random_uuid()),
   (o,p2,'AYT','Fixture B','2026-12-01','[{"section":"MATH","correct":10,"incorrect":4}]',a,gen_random_uuid()),
   (o,p1,'YDT','Fixture C','2026-12-01','[{"section":"LANGUAGE","correct":60,"incorrect":4}]',a,gen_random_uuid());
  p:=jsonb_build_object('examType','AYT','from','2026-11-01','to','2026-12-31','classId',null,'privateOnly',false);
  j:=public.education_school_exam_analytics(o,a,h,p);
  IF j->>'cohortCount'<>'2' OR j->>'classCount'<>'2' OR j->>'resultCount'<>'2' OR jsonb_array_length(j->'rows')<>2 THEN RAISE EXCEPTION 'Admin report mismatch %',j; END IF;
  j:=public.education_school_exam_analytics(o,t,h,p);
  IF j->>'cohortCount'<>'1' OR j->>'resultCount'<>'1' OR j->'rows'->0->>'studentId'<>p1 OR j->'rows'->0->'result'->'scores'->0->>'questionCount'<>'40' THEN RAISE EXCEPTION 'Teacher scope mismatch %',j;END IF;
  edit:=jsonb_build_object('id',j#>>'{rows,0,result,id}','studentId',p1,'revision',j#>>'{rows,0,result,revision}','expected','{}'::jsonb,'points','{"SAY":415.12345,"EA":400}'::jsonb);
  BEGIN PERFORM public.education_save_exam_points(o,t,h,edit);RAISE EXCEPTION 'teacher edited';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
  BEGIN PERFORM public.education_save_exam_points(o,a,h,jsonb_set(edit,'{points,SAY}','501'));RAISE EXCEPTION 'invalid';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
  PERFORM public.education_save_exam_points(o,a,h,edit);
  BEGIN PERFORM public.education_save_exam_points(o,a,h,edit);RAISE EXCEPTION 'stale';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
  IF public.education_school_exam_analytics(o,t,h,p)#>>'{rows,0,result,points,SAY}' IS DISTINCT FROM '415.12345' THEN RAISE EXCEPTION 'missing score'; END IF;
  BEGIN PERFORM public.education_school_exam_analytics(o,t,h,p||jsonb_build_object('classId',other));RAISE EXCEPTION 'Unassigned class accepted';EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_school_exam_analytics(o,limited,h,p);RAISE EXCEPTION 'Limited admin accepted';EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_school_exam_analytics(o,u1,h,p);RAISE EXCEPTION 'Student peer report accepted';EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_school_exam_analytics(o,t,m,p);RAISE EXCEPTION 'Wrong type accepted';EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  j:=public.education_school_exam_analytics(o,a,h,p||jsonb_build_object('classId',other));
  IF j->>'cohortCount'<>'1' OR j->'rows'->0->>'studentId'<>p2 THEN RAISE EXCEPTION 'Class filter mismatch %',j; END IF;
  j:=public.education_school_exam_analytics(o,a,m,p||jsonb_build_object('examType','LGS'));
  IF j->>'resultCount'<>'1' OR j->'rows'->0->>'studentId'<>pm THEN RAISE EXCEPTION 'LGS scope mismatch %',j; END IF;
  -- 125: both scoped individual views must use the current LGS revision.
  IF public.education_teacher_exam_preview(o,t,m,pm)#>>'{results,0,lgsPoint}' IS NOT NULL
    OR public.education_student_progress_snapshot(o,um,m)#>>'{exams,results,0,lgsPoint}' IS NOT NULL
    THEN RAISE EXCEPTION 'Missing point became a number'; END IF;
  edit:=jsonb_build_object('id',j#>>'{rows,0,result,id}','studentId',pm,'revision',j#>>'{rows,0,result,revision}',
    'expected','{}'::jsonb,'points','{"LGS":412.34567}'::jsonb);
  SET LOCAL ROLE service_role;
  PERFORM public.education_save_exam_points(o,a,m,edit);
  IF public.education_teacher_exam_preview(o,t,m,pm)#>>'{results,0,lgsPoint}' IS DISTINCT FROM '412.34567'
    OR public.education_student_progress_snapshot(o,um,m)#>>'{exams,results,0,lgsPoint}' IS DISTINCT FROM '412.34567'
    THEN RAISE EXCEPTION 'Missing individual LGS point'; END IF;
  PERFORM public.education_save_exam_points(o,a,m,edit||jsonb_build_object('expected',edit->'points','points','{"LGS":0}'::jsonb));
  IF public.education_teacher_exam_preview(o,t,m,pm)#>>'{results,0,lgsPoint}' IS DISTINCT FROM '0'
    OR public.education_student_progress_snapshot(o,um,m)#>>'{exams,results,0,lgsPoint}' IS DISTINCT FROM '0'
    THEN RAISE EXCEPTION 'Zero LGS point lost'; END IF;
  RESET ROLE;
  UPDATE public.student_exam_results SET subject_scores=jsonb_set(subject_scores,'{0,correct}','11')
    WHERE organization_id=o AND student_id=pm AND import_id=imp;
  IF public.education_teacher_exam_preview(o,t,m,pm)#>>'{results,0,lgsPoint}' IS NOT NULL
    OR public.education_student_progress_snapshot(o,um,m)#>>'{exams,results,0,lgsPoint}' IS NOT NULL
    THEN RAISE EXCEPTION 'Stale LGS point'; END IF;
  j:=public.education_school_exam_analytics(o,a,h,p||jsonb_build_object('from','2026-12-02'));
  IF j->>'resultCount'<>'0' THEN RAISE EXCEPTION 'Date filter mismatch'; END IF;
  UPDATE public.teacher_class_relations SET is_active=false WHERE id=o||'-rh';
  BEGIN PERFORM public.education_school_exam_analytics(o,t,h,p);RAISE EXCEPTION 'Revoked assignment accepted';EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic analytics passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END
$test$;
