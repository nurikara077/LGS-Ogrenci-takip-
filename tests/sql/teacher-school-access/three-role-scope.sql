-- Isolated synthetic fixture only. Roll back all example records.
DO $test$
DECLARE
  org text := 'scope-' || gen_random_uuid();
  other_org text := org || '-other';
  admin_id text := org || '-admin';
  teacher_id text := org || '-teacher';
  pupil text := org || '-student';
  target_org text;
  level_id public.education_level;
  j jsonb;
BEGIN
  BEGIN
    INSERT INTO public.organizations(id,name,code)
      VALUES (org,'Synthetic school',org),(other_org,'Second school',other_org);
    INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES
      (admin_id,org,admin_id||'@example.invalid','Admin','ADMIN'),
      (teacher_id,org,teacher_id||'@example.invalid','Teacher','TEACHER'),
      (pupil,org,pupil||'@example.invalid','Student','STUDENT'),
      (org||'-peer',org,org||'-peer@example.invalid','Peer','STUDENT'),
      (org||'-second',other_org,org||'-second@example.invalid','Second','STUDENT');
    INSERT INTO public.user_education_level_access(organization_id,user_id,education_level)
      SELECT organization_id,id,'MIDDLE_SCHOOL'::public.education_level
      FROM public.users WHERE organization_id IN (org,other_org) ON CONFLICT DO NOTHING;
    INSERT INTO public.students(id,organization_id,user_id,education_level) VALUES
      (org||'-p1',org,pupil,'MIDDLE_SCHOOL'),
      (org||'-p2',org,org||'-peer','MIDDLE_SCHOOL'),
      (org||'-p3',other_org,org||'-second','MIDDLE_SCHOOL');
    INSERT INTO public.subjects(id,organization_id,name,code,education_level)
      VALUES (org||'-sub',org,'Test','T','MIDDLE_SCHOOL');
    INSERT INTO public.teachers(id,organization_id,user_id,branch_subject_id,education_level)
      VALUES (org||'-t',org,teacher_id,org||'-sub','MIDDLE_SCHOOL');
    INSERT INTO public.teacher_student_relations(id,organization_id,teacher_id,student_id,relation_type,education_level)
      VALUES (org||'-r',org,org||'-t',org||'-p1','PRIVATE_TUTOR','MIDDLE_SCHOOL');

    SET LOCAL ROLE service_role;
    j := public.education_admin_school_student_directory(org,admin_id,'MIDDLE_SCHOOL');
    IF j->>'studentCount' IS DISTINCT FROM '2'
       OR NOT (j->'students' @> jsonb_build_array(jsonb_build_object('id',org||'-p1'),jsonb_build_object('id',org||'-p2'))) THEN
      RAISE EXCEPTION 'Administrator roster mismatch';
    END IF;
    j := public.education_teacher_portal_students_preview(org,teacher_id,'MIDDLE_SCHOOL');
    IF j->>'studentCount' IS DISTINCT FROM '1' OR j->'students'->0->>'id' IS DISTINCT FROM org||'-p1' THEN
      RAISE EXCEPTION 'Teacher roster mismatch';
    END IF;
    j := public.education_student_portal_snapshot(org,pupil,'MIDDLE_SCHOOL');
    IF j->>'studentId' IS DISTINCT FROM org||'-p1' THEN RAISE EXCEPTION 'Student identity mismatch'; END IF;

    FOR target_org,level_id IN VALUES (other_org,'MIDDLE_SCHOOL'::public.education_level),(org,'HIGH_SCHOOL'::public.education_level) LOOP
      BEGIN
        PERFORM public.education_admin_school_student_directory(target_org,admin_id,level_id);
        RAISE EXCEPTION 'Out-of-scope admin request accepted';
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
      BEGIN
        PERFORM public.education_teacher_portal_students_preview(target_org,teacher_id,level_id);
        RAISE EXCEPTION 'Out-of-scope teacher request accepted';
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
      BEGIN
        PERFORM public.education_student_portal_snapshot(target_org,pupil,level_id);
        RAISE EXCEPTION 'Out-of-scope student request accepted';
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
    END LOOP;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Rollback synthetic fixture';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
END
$test$;
