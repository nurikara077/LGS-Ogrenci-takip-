-- Synthetic fixture rolls back even when every assertion passes.
-- Execute after teacher_assignment_effective_access, in a disposable database.
DO $test$
DECLARE
  org text := 'edu-auto-' || gen_random_uuid()::text;
  teacher text := org || '-teacher';
  admin_id text := org || '-admin';
  student_id text := org || '-student';
  pupil text := org || '-pupil';
  middle public.education_level[] := ARRAY['MIDDLE_SCHOOL'::public.education_level];
  high public.education_level[] := ARRAY['HIGH_SCHOOL'::public.education_level];
  both_levels public.education_level[] := ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[];
  empty_levels public.education_level[] := ARRAY[]::public.education_level[];
  metadata jsonb;
BEGIN
  IF has_function_privilege('anon','public.education_teacher_school_access(text,text)','EXECUTE')
    OR has_function_privilege('authenticated','public.education_teacher_school_access(text,text)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.education_teacher_school_access(text,text)','EXECUTE')
    OR NOT has_schema_privilege('service_role','education_private','USAGE') THEN
    RAISE EXCEPTION 'Metadata RPC privileges incorrect';
  END IF;
  BEGIN
    INSERT INTO public.organizations(id,name,code) VALUES (org,'Synthetic scope test',org);
    INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES
      (teacher,org,teacher||'@example.invalid','Test Teacher','TEACHER'),
      (admin_id,org,admin_id||'@example.invalid','Test Admin','ADMIN'),
      (student_id,org,student_id||'@example.invalid','Test Student','STUDENT');
    IF EXISTS (SELECT 1 FROM public.user_education_level_access WHERE organization_id=org AND user_id=teacher) THEN
      RAISE EXCEPTION 'New teacher receives an implicit access grant';
    END IF;
    INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES
      (org,admin_id,'HIGH_SCHOOL'),(org,teacher,'MIDDLE_SCHOOL'),(org,teacher,'HIGH_SCHOOL');
    INSERT INTO public.subjects(id,organization_id,name,code,education_level) VALUES
      (org||'-ms',org,'Test Science','MS','MIDDLE_SCHOOL'),
      (org||'-hs',org,'Test Physics','HS','HIGH_SCHOOL');
    INSERT INTO public.classes(id,organization_id,name,grade_level,academic_year,education_level) VALUES
      (org||'-mc',org,'8-T',8,'2026-2027','MIDDLE_SCHOOL'),
      (org||'-hc',org,'9-T',9,'2026-2027','HIGH_SCHOOL');
    INSERT INTO public.teachers(id,organization_id,user_id,branch_subject_id,education_level) VALUES
      (org||'-mt',org,teacher,org||'-ms','MIDDLE_SCHOOL'),
      (org||'-ht',org,teacher,org||'-hs','HIGH_SCHOOL');
    INSERT INTO public.students(id,organization_id,user_id,class_id,education_level)
      VALUES (pupil,org,student_id,org||'-hc','HIGH_SCHOOL');
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM empty_levels THEN
      RAISE EXCEPTION 'Teacher profile or stale grant opened a school';
    END IF;
    metadata := public.education_teacher_school_access(org,teacher);
    IF metadata->>'status' IS DISTINCT FROM 'NO_ASSIGNMENTS' OR metadata->'defaultLevel' IS DISTINCT FROM 'null'::jsonb THEN
      RAISE EXCEPTION 'Unassigned teacher default incorrect';
    END IF;
    PERFORM set_config('lgs.catalog_scope',jsonb_build_object('lgs_organization_id',org,'lgs_user_id',admin_id,'lgs_education_level','HIGH_SCHOOL')::text,true);
    IF NOT education_private.has_education_access() OR NOT education_private.assessment_teacher_has_level(teacher) THEN
      RAISE EXCEPTION 'Admin unable to create first high school assignment';
    END IF;
    BEGIN
      PERFORM education_private.set_account_access(org,admin_id,teacher,high,both_levels);
      RAISE EXCEPTION 'Manual teacher access change accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    PERFORM set_config('lgs.catalog_scope',jsonb_build_object('lgs_organization_id',org,'lgs_user_id',teacher,'lgs_education_level','HIGH_SCHOOL')::text,true);
    IF education_private.has_education_access() OR education_private.assessment_teacher_has_level(teacher) THEN
      RAISE EXCEPTION 'Stale grant or non-admin allowed';
    END IF;
    INSERT INTO public.teacher_class_relations(id,organization_id,teacher_id,class_id,subject_id,education_level)
      VALUES (org||'-hr',org,org||'-ht',org||'-hc',org||'-hs','HIGH_SCHOOL');
    metadata := public.education_teacher_school_access(org,teacher);
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM high
      OR NOT education_private.has_education_access()
      OR metadata->>'defaultLevel' IS DISTINCT FROM 'HIGH_SCHOOL'
      OR metadata->'allowedLevels' IS DISTINCT FROM to_jsonb(high) THEN
      RAISE EXCEPTION 'First high school class failed';
    END IF;
    PERFORM set_config('lgs.catalog_scope',jsonb_build_object('lgs_organization_id',org,'lgs_user_id',teacher,'lgs_education_level','MIDDLE_SCHOOL')::text,true);
    IF education_private.has_education_access() THEN RAISE EXCEPTION 'Unassigned middle school accessible'; END IF;
    INSERT INTO public.teacher_class_relations(id,organization_id,teacher_id,class_id,subject_id,education_level)
      VALUES (org||'-mr',org,org||'-mt',org||'-mc',org||'-ms','MIDDLE_SCHOOL');
    metadata := public.education_teacher_school_access(org,teacher);
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM both_levels
      OR NOT education_private.has_education_access()
      OR metadata->>'defaultLevel' IS DISTINCT FROM 'MIDDLE_SCHOOL'
      OR metadata->'allowedLevels' IS DISTINCT FROM to_jsonb(both_levels) THEN
      RAISE EXCEPTION 'Both schools or default failed';
    END IF;
    UPDATE public.teacher_class_relations SET is_active=false WHERE id=org||'-hr';
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM middle THEN
      RAISE EXCEPTION 'Last high school class was not revoked';
    END IF;
    INSERT INTO public.teacher_student_relations(id,organization_id,teacher_id,student_id,relation_type,education_level)
      VALUES (org||'-sr',org,org||'-ht',pupil,'PRIVATE_TUTOR','HIGH_SCHOOL');
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM both_levels THEN
      RAISE EXCEPTION 'Private student did not grant high school';
    END IF;
    UPDATE public.users SET is_active=false WHERE id=student_id;
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM middle THEN
      RAISE EXCEPTION 'Inactive pupil account retains access';
    END IF;
    UPDATE public.users SET is_active=true WHERE id=student_id;
    UPDATE public.students SET is_active=false WHERE id=pupil;
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM middle THEN
      RAISE EXCEPTION 'Inactive pupil retains access';
    END IF;
    UPDATE public.students SET is_active=true WHERE id=pupil;
    UPDATE public.classes SET is_active=false WHERE id=org||'-hc';
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM middle THEN
      RAISE EXCEPTION 'Inactive pupil class retains access';
    END IF;
    UPDATE public.classes SET is_active=true WHERE id=org||'-hc';
    UPDATE public.students SET class_id=NULL WHERE id=pupil;
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM both_levels THEN
      RAISE EXCEPTION 'Explicitly leveled classless private pupil denied';
    END IF;
    UPDATE public.subjects SET is_active=false WHERE id=org||'-ms';
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM high
      OR education_private.has_education_access() THEN
      RAISE EXCEPTION 'Inactive middle school subject retains access';
    END IF;
    UPDATE public.teachers SET is_active=false WHERE id=org||'-ht';
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM empty_levels THEN
      RAISE EXCEPTION 'Inactive teacher profile retains access';
    END IF;
    UPDATE public.teachers SET is_active=true WHERE id=org||'-ht';
    IF education_private.teacher_assignment_levels(org||'-wrong',teacher) IS DISTINCT FROM empty_levels THEN
      RAISE EXCEPTION 'Cross-organization access';
    END IF;
    UPDATE public.users SET is_active=false WHERE id=teacher;
    IF education_private.teacher_assignment_levels(org,teacher) IS DISTINCT FROM empty_levels THEN
      RAISE EXCEPTION 'Inactive teacher account retains access';
    END IF;
    BEGIN
      PERFORM public.education_teacher_school_access(org,teacher);
      RAISE EXCEPTION 'Inactive account metadata accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    -- Use an application-specific exception to roll back only the fixture.
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='All synthetic access assertions passed; rolling back fixture';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
END;
$test$;
