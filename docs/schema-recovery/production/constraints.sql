-- Salt okunur referans arşivi. Otomatik kurulum için kullanmayın.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;

ALTER TABLE public.auth_credentials ADD CONSTRAINT auth_credentials_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE public.auth_credentials ADD CONSTRAINT auth_credentials_pkey PRIMARY KEY (user_id);

ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_class_id_fkey FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE RESTRICT;
ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_resource_id_fkey FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE RESTRICT;
ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_pkey PRIMARY KEY (id);

ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_page_number_check CHECK ((page_number > 0));
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_assignment_id_fkey FOREIGN KEY (assignment_id) REFERENCES student_resource_assignments(id) ON DELETE CASCADE;
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_resource_id_fkey FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE RESTRICT;
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT;
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_task_id_fkey FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL;
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_pkey PRIMARY KEY (id);

ALTER TABLE public.homework_write_requests ADD CONSTRAINT homework_write_requests_request_key_check CHECK (((length(request_key) >= 16) AND (length(request_key) <= 128)));
ALTER TABLE public.homework_write_requests ADD CONSTRAINT homework_write_requests_pkey PRIMARY KEY (organization_id, actor_id, operation, request_key);

ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_evidence_ref_check CHECK ((length(TRIM(BOTH FROM evidence_ref)) > 0));
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_mode_check CHECK ((mode = ANY (ARRAY['CONVERT'::text, 'HISTORICAL'::text])));
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_task_id_fkey FOREIGN KEY (task_id) REFERENCES tasks(id);
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_pkey PRIMARY KEY (id);
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_organization_id_task_id_id_key UNIQUE (organization_id, task_id, id);
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_organization_id_task_id_plan_h_key UNIQUE (organization_id, task_id, plan_hash);

ALTER TABLE public.notifications ADD CONSTRAINT notifications_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

ALTER TABLE public.organizations ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);

ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_check CHECK ((((start_page IS NULL) AND (end_page IS NULL)) OR ((start_page IS NOT NULL) AND (end_page IS NOT NULL) AND (start_page > 0) AND (end_page >= start_page))));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_check1 CHECK (((state <> 'PUBLISHED'::text) OR (NULLIF(TRIM(BOTH FROM evidence_ref), ''::text) IS NOT NULL)));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_question_count_check CHECK (((question_count >= 1) AND (question_count <= 10000)));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_revision_check CHECK ((revision > 0));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_state_check CHECK ((state = ANY (ARRAY['DRAFT'::text, 'PUBLISHED'::text, 'ARCHIVED'::text])));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_test_number_check CHECK (((test_number >= 1) AND (test_number <= 100000)));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_organization_id_resource_id_resource_topic__fkey FOREIGN KEY (organization_id, resource_id, resource_topic_id) REFERENCES resource_topics(organization_id, resource_id, id);
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_pkey PRIMARY KEY (id);
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_organization_id_resource_id_id_key UNIQUE (organization_id, resource_id, id);
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_organization_id_resource_id_resource_topic_i_key UNIQUE (organization_id, resource_id, resource_topic_id, test_number);

ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_code_check CHECK ((length(TRIM(BOTH FROM code)) > 0));
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_name_check CHECK ((length(TRIM(BOTH FROM name)) > 0));
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_organization_id_resource_id_fkey FOREIGN KEY (organization_id, resource_id) REFERENCES resources(organization_id, id);
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_pkey PRIMARY KEY (id);
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_organization_id_resource_id_code_key UNIQUE (organization_id, resource_id, code);
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_organization_id_resource_id_id_key UNIQUE (organization_id, resource_id, id);

ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_resource_id_fkey FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE RESTRICT;
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT;
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL;
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_pkey PRIMARY KEY (id);

ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_check CHECK ((((correct_count IS NULL) AND (incorrect_count IS NULL) AND (blank_count IS NULL)) OR ((correct_count IS NOT NULL) AND (incorrect_count IS NOT NULL) AND (blank_count IS NOT NULL) AND (correct_count >= 0) AND (incorrect_count >= 0) AND (blank_count >= 0))));
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_revision_check CHECK ((revision > 0));
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_source_check CHECK ((source = ANY (ARRAY['STUDENT_SUBMISSION'::text, 'LEGACY_EVIDENCE'::text])));
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_organization_id_study_record_id_task_fkey FOREIGN KEY (organization_id, study_record_id, task_id, student_id) REFERENCES study_records(organization_id, id, task_id, student_id);
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_organization_id_task_id_student_id_t_fkey FOREIGN KEY (organization_id, task_id, student_id, task_test_id) REFERENCES task_tests(organization_id, task_id, student_id, id);
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_pkey PRIMARY KEY (organization_id, task_test_id);
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_organization_id_study_record_id_key UNIQUE (organization_id, study_record_id);

ALTER TABLE public.students ADD CONSTRAINT students_class_id_fkey FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL;
ALTER TABLE public.students ADD CONSTRAINT students_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.students ADD CONSTRAINT students_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT;
ALTER TABLE public.students ADD CONSTRAINT students_pkey PRIMARY KEY (id);
ALTER TABLE public.students ADD CONSTRAINT students_user_id_key UNIQUE (user_id);

ALTER TABLE public.study_records ADD CONSTRAINT study_records_actual_question_count_check CHECK ((actual_question_count >= 0));
ALTER TABLE public.study_records ADD CONSTRAINT study_records_check CHECK (((start_page IS NULL) OR (end_page IS NULL) OR (end_page >= start_page)));
ALTER TABLE public.study_records ADD CONSTRAINT study_records_duration_minutes_check CHECK (((duration_minutes IS NULL) OR (duration_minutes >= 0)));
ALTER TABLE public.study_records ADD CONSTRAINT study_records_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.study_records ADD CONSTRAINT study_records_resource_id_fkey FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE RESTRICT;
ALTER TABLE public.study_records ADD CONSTRAINT study_records_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT;
ALTER TABLE public.study_records ADD CONSTRAINT study_records_task_id_fkey FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL;
ALTER TABLE public.study_records ADD CONSTRAINT test_homework_study_subject_fk FOREIGN KEY (organization_id, subject_id) REFERENCES subjects(organization_id, id) NOT VALID;
ALTER TABLE public.study_records ADD CONSTRAINT study_records_pkey PRIMARY KEY (id);
ALTER TABLE public.study_records ADD CONSTRAINT test_homework_study_scope UNIQUE (organization_id, id, task_id, student_id);

ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_check CHECK (((origin <> 'LEGACY_REVIEWED'::text) OR (conversion_id IS NOT NULL)));
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_origin_check CHECK ((origin = ANY (ARRAY['ASSIGNED'::text, 'LEGACY_REVIEWED'::text])));
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_question_count_check CHECK (((question_count >= 1) AND (question_count <= 10000)));
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_snapshot_check CHECK ((jsonb_typeof(snapshot) = 'object'::text));
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_sort_order_check CHECK ((sort_order > 0));
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_organization_id_resource_id_resource_test_id_fkey FOREIGN KEY (organization_id, resource_id, resource_test_id) REFERENCES resource_tests(organization_id, resource_id, id);
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_organization_id_task_id_conversion_id_fkey FOREIGN KEY (organization_id, task_id, conversion_id) REFERENCES legacy_task_test_conversions(organization_id, task_id, id);
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_organization_id_task_id_student_id_resource_id_fkey FOREIGN KEY (organization_id, task_id, student_id, resource_id) REFERENCES tasks(organization_id, id, student_id, resource_id);
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_pkey PRIMARY KEY (id);
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_organization_id_task_id_student_id_id_key UNIQUE (organization_id, task_id, student_id, id);

ALTER TABLE public.tasks ADD CONSTRAINT tasks_assignment_batch_kind_check CHECK ((((class_assignment_batch_id IS NULL) OR (assignment_kind = 'CLASS'::text)) AND ((assignment_kind IS DISTINCT FROM 'CLASS'::text) OR (class_assignment_batch_id IS NOT NULL)) AND ((assignment_kind IS DISTINCT FROM 'MAKEUP'::text) OR (class_assignment_batch_id IS NULL))));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_assignment_kind_check CHECK (((assignment_kind IS NULL) OR (assignment_kind = ANY (ARRAY['CLASS'::text, 'INDIVIDUAL'::text, 'MAKEUP'::text]))));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_check CHECK (((start_page IS NULL) OR (end_page IS NULL) OR (end_page >= start_page)));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_class_assignment_batch_fk FOREIGN KEY (class_assignment_batch_id, organization_id) REFERENCES class_task_assignment_batches(id, organization_id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_resource_id_fkey FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE RESTRICT;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_resource_topic_id_fkey FOREIGN KEY (resource_topic_id) REFERENCES resource_topics(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE RESTRICT;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_weekly_plan_id_fkey FOREIGN KEY (weekly_plan_id) REFERENCES weekly_plans(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);
ALTER TABLE public.tasks ADD CONSTRAINT test_homework_tasks_scope UNIQUE (organization_id, id, student_id, resource_id);

ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_resource_id_fkey FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE RESTRICT;
ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE RESTRICT;
ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_pkey PRIMARY KEY (id);

ALTER TABLE public.teachers ADD CONSTRAINT teachers_branch_subject_id_fkey FOREIGN KEY (branch_subject_id) REFERENCES subjects(id) ON DELETE SET NULL;
ALTER TABLE public.teachers ADD CONSTRAINT teachers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.teachers ADD CONSTRAINT teachers_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT;
ALTER TABLE public.teachers ADD CONSTRAINT teachers_pkey PRIMARY KEY (id);
ALTER TABLE public.teachers ADD CONSTRAINT teachers_user_id_key UNIQUE (user_id);

ROLLBACK;
