DO $test$
DECLARE
  org text:='edu-portal-'||gen_random_uuid()::text;
  actor text:=org||'-teacher';
  snapshot jsonb;
BEGIN
  IF has_function_privilege('anon','public.education_teacher_portal_students_preview(text,text,public.education_level)','EXECUTE')
    OR has_function_privilege('authenticated','public.education_teacher_portal_students_preview(text,text,public.education_level)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.education_teacher_portal_students_preview(text,text,public.education_level)','EXECUTE') THEN
    RAISE EXCEPTION 'Unexpected portal RPC privileges';
  END IF;
  BEGIN
    INSERT INTO public.organizations(id,name,code) VALUES (org,'Portal synthetic',org),(org||'-foreign','Foreign synthetic',org||'-foreign');
    INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES
      (actor,org,actor||'@example.invalid','Teacher','TEACHER'),
      (org||'-m',org,org||'-m@example.invalid','Middle pupil','STUDENT'),
      (org||'-h',org,org||'-h@example.invalid','High pupil','STUDENT'),
      (org||'-p',org,org||'-p@example.invalid','Private pupil','STUDENT'),
      (org||'-u',org,org||'-u@example.invalid','Unassigned pupil','STUDENT'),
      (org||'-f',org||'-foreign',org||'-f@example.invalid','Foreign pupil','STUDENT');
    INSERT INTO public.subjects(id,organization_id,name,code,education_level) VALUES
      (org||'-ms',org,'Middle','MS','MIDDLE_SCHOOL'),(org||'-hs',org,'High','HS','HIGH_SCHOOL');
    INSERT INTO public.classes(id,organization_id,name,grade_level,academic_year,education_level) VALUES
      (org||'-mc',org,'8-T',8,'2026-2027','MIDDLE_SCHOOL'),(org||'-hc',org,'9-T',9,'2026-2027','HIGH_SCHOOL'),
      (org||'-uc',org,'9-U',9,'2026-2027','HIGH_SCHOOL');
    INSERT INTO public.teachers(id,organization_id,user_id,branch_subject_id,education_level) VALUES
      (org||'-mt',org,actor,org||'-ms','MIDDLE_SCHOOL'),(org||'-ht',org,actor,org||'-hs','HIGH_SCHOOL');
    INSERT INTO public.students(id,organization_id,user_id,class_id,education_level) VALUES
      (org||'-mp',org,org||'-m',org||'-mc','MIDDLE_SCHOOL'),
      (org||'-hp',org,org||'-h',org||'-hc','HIGH_SCHOOL'),
      (org||'-pp',org,org||'-p',NULL,'HIGH_SCHOOL'),
      (org||'-up',org,org||'-u',org||'-uc','HIGH_SCHOOL'),
      (org||'-fp',org||'-foreign',org||'-f',NULL,'HIGH_SCHOOL');
    snapshot:=public.education_teacher_portal_students_preview(org,actor,NULL);
    IF snapshot->'educationLevel' IS DISTINCT FROM 'null'::jsonb OR snapshot->>'studentCount' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'No assignment snapshot failed'; END IF;
    INSERT INTO public.teacher_class_relations(id,organization_id,teacher_id,class_id,subject_id,education_level) VALUES
      (org||'-hr',org,org||'-ht',org||'-hc',org||'-hs','HIGH_SCHOOL');
    snapshot:=public.education_teacher_portal_students_preview(org,actor,NULL);
    IF snapshot->>'educationLevel' IS DISTINCT FROM 'HIGH_SCHOOL' OR snapshot->>'studentCount' IS DISTINCT FROM '1'
      OR snapshot->'students'->0->>'id' IS DISTINCT FROM org||'-hp' THEN RAISE EXCEPTION 'High-only default or student scope failed'; END IF;
    BEGIN
      PERFORM public.education_teacher_portal_students_preview(org,actor,'MIDDLE_SCHOOL');
      RAISE EXCEPTION 'Unassigned middle school accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    INSERT INTO public.teacher_class_relations(id,organization_id,teacher_id,class_id,subject_id,education_level) VALUES
      (org||'-mr',org,org||'-mt',org||'-mc',org||'-ms','MIDDLE_SCHOOL');
    INSERT INTO public.teacher_student_relations(id,organization_id,teacher_id,student_id,relation_type,education_level) VALUES
      (org||'-private',org,org||'-ht',org||'-pp','PRIVATE_TUTOR','HIGH_SCHOOL'),
      (org||'-duplicate',org,org||'-ht',org||'-hp','PRIVATE_TUTOR','HIGH_SCHOOL');
    snapshot:=public.education_teacher_portal_students_preview(org,actor,NULL);
    IF snapshot->>'educationLevel' IS DISTINCT FROM 'MIDDLE_SCHOOL' OR snapshot->>'studentCount' IS DISTINCT FROM '1'
      OR snapshot->'students'->0->>'id' IS DISTINCT FROM org||'-mp' THEN RAISE EXCEPTION 'Dual default failed'; END IF;
    snapshot:=public.education_teacher_portal_students_preview(org,actor,'HIGH_SCHOOL');
    IF snapshot->>'studentCount' IS DISTINCT FROM '2'
      OR NOT (snapshot->'students' @> jsonb_build_array(jsonb_build_object('id',org||'-hp','individuallyAssigned',true)))
      OR NOT (snapshot->'students' @> jsonb_build_array(jsonb_build_object('id',org||'-pp','className',NULL,'gradeLevel',NULL,'individuallyAssigned',true))) THEN
      RAISE EXCEPTION 'Duplicate, direct, unrelated or cross-school pupil scope failed';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(snapshot->'students') s WHERE s ?| ARRAY['email','phone','notes','userId']) THEN
      RAISE EXCEPTION 'Unexpected personal fields';
    END IF;
    UPDATE public.users SET is_active=false WHERE id=org||'-p';
    snapshot:=public.education_teacher_portal_students_preview(org,actor,'HIGH_SCHOOL');
    IF snapshot->>'studentCount' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Inactive direct pupil leaked'; END IF;
    UPDATE public.teacher_class_relations SET is_active=false WHERE id=org||'-hr';
    UPDATE public.teacher_student_relations SET is_active=false WHERE id=org||'-duplicate';
    BEGIN
      PERFORM public.education_teacher_portal_students_preview(org,actor,'HIGH_SCHOOL');
      RAISE EXCEPTION 'Revoked school accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.education_teacher_portal_students_preview(org||'-foreign',actor,NULL);
      RAISE EXCEPTION 'Other organization accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Portal tests passed; rolling back fixture';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
END;
$test$;
