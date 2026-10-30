DO $migration$
DECLARE
  v_definition text;
  v_old text := $old$
  IF v_resource_id IS NOT NULL THEN
    SELECT teacher_resource_assignments.id
      INTO v_resource_assignment_id
      FROM public.teacher_resource_assignments
      JOIN public.teachers
        ON teachers.id = teacher_resource_assignments.teacher_id
       AND teachers.organization_id::text = p_organization_id
       AND teachers.is_active = true
       AND teachers.branch_subject_id::text = p_subject_id
      JOIN public.resources
        ON resources.id = teacher_resource_assignments.resource_id
       AND resources.organization_id::text = p_organization_id
       AND resources.subject_id::text = p_subject_id
       AND resources.is_archived = false
       AND resources.is_deleted = false
     WHERE teacher_resource_assignments.organization_id::text = p_organization_id
       AND teacher_resource_assignments.teacher_id::text = p_teacher_id
       AND teacher_resource_assignments.resource_id::text = v_resource_id
       AND teacher_resource_assignments.is_active = true
     FOR SHARE OF teacher_resource_assignments, teachers, resources;
    IF v_resource_assignment_id IS NULL THEN
      RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE';
    END IF;
  END IF;
$old$;
  v_new text := $new$
  IF v_resource_id IS NOT NULL THEN
    SELECT teacher_resource_assignments.id
      INTO v_resource_assignment_id
      FROM public.teacher_resource_assignments
      JOIN public.teachers
        ON teachers.id = teacher_resource_assignments.teacher_id
       AND teachers.organization_id::text = p_organization_id
       AND teachers.is_active = true
       AND teachers.branch_subject_id::text = p_subject_id
      JOIN public.resources
        ON resources.id = teacher_resource_assignments.resource_id
       AND resources.organization_id::text = p_organization_id
       AND resources.subject_id::text = p_subject_id
       AND resources.is_archived = false
       AND resources.is_deleted = false
     WHERE teacher_resource_assignments.organization_id::text = p_organization_id
       AND teacher_resource_assignments.teacher_id::text = p_teacher_id
       AND teacher_resource_assignments.resource_id::text = v_resource_id
       AND teacher_resource_assignments.is_active = true
     FOR SHARE OF teacher_resource_assignments, teachers, resources;

    IF v_resource_assignment_id IS NULL AND v_actor_role = 'TEACHER' THEN
      SELECT class_resource_assignments.id
        INTO v_resource_assignment_id
        FROM public.class_resource_assignments
        JOIN public.teacher_class_relations
          ON teacher_class_relations.organization_id::text = p_organization_id
         AND teacher_class_relations.teacher_id::text = p_teacher_id
         AND teacher_class_relations.class_id::text = p_class_id
         AND teacher_class_relations.subject_id::text = p_subject_id
         AND teacher_class_relations.is_active = true
        JOIN public.teachers
          ON teachers.id = teacher_class_relations.teacher_id
         AND teachers.user_id::text = p_actor_id
         AND teachers.organization_id::text = p_organization_id
         AND teachers.branch_subject_id::text = p_subject_id
         AND teachers.is_active = true
        JOIN public.classes
          ON classes.id = class_resource_assignments.class_id
         AND classes.organization_id::text = p_organization_id
         AND classes.is_active = true
        JOIN public.resources
          ON resources.id = class_resource_assignments.resource_id
         AND resources.organization_id::text = p_organization_id
         AND resources.subject_id::text = p_subject_id
         AND resources.is_archived = false
         AND resources.is_deleted = false
       WHERE class_resource_assignments.organization_id::text = p_organization_id
         AND class_resource_assignments.class_id::text = p_class_id
         AND class_resource_assignments.resource_id::text = v_resource_id
         AND class_resource_assignments.is_active = true
       FOR SHARE OF class_resource_assignments, teacher_class_relations, teachers, classes, resources;
    END IF;

    IF v_resource_assignment_id IS NULL THEN
      RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE';
    END IF;
  END IF;
$new$;
BEGIN
  SELECT pg_catalog.pg_get_functiondef(
    'public.create_class_tasks_atomic(text, text, text, text, text, text, jsonb)'::regprocedure
  )
    INTO v_definition;

  IF v_definition IS NULL
    OR pg_catalog.length(v_definition) - pg_catalog.length(pg_catalog.replace(v_definition, v_old, ''))
      <> pg_catalog.length(v_old) THEN
    RAISE EXCEPTION 'Expected one known resource authorization block in create_class_tasks_atomic.';
  END IF;

  EXECUTE pg_catalog.replace(v_definition, v_old, v_new);
END;
$migration$;
