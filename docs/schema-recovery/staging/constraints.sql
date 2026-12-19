-- Salt okunur referans arşivi. Otomatik kurulum için kullanmayın.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;

ALTER TABLE public.auth_credentials ADD CONSTRAINT auth_credentials_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE public.auth_credentials ADD CONSTRAINT auth_credentials_pkey PRIMARY KEY (user_id);

ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_assigner_tenant_fk FOREIGN KEY (organization_id, assigned_by) REFERENCES users(organization_id, id);
ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_class_tenant_fk FOREIGN KEY (organization_id, class_id) REFERENCES classes(organization_id, id);
ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_level_class_id_fk FOREIGN KEY (organization_id, education_level, class_id) REFERENCES classes(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_level_resource_id_fk FOREIGN KEY (organization_id, education_level, resource_id) REFERENCES resources(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_resource_tenant_fk FOREIGN KEY (organization_id, resource_id) REFERENCES resources(organization_id, id);
ALTER TABLE public.class_resource_assignments ADD CONSTRAINT class_resource_assignments_pkey PRIMARY KEY (id);

ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_page_number_check CHECK ((page_number > 0));
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_assignment_tenant_fk FOREIGN KEY (organization_id, assignment_id, student_id, resource_id) REFERENCES student_resource_assignments(organization_id, id, student_id, resource_id);
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_level_assignment_id_fk FOREIGN KEY (organization_id, education_level, assignment_id) REFERENCES student_resource_assignments(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_level_resource_id_fk FOREIGN KEY (organization_id, education_level, resource_id) REFERENCES resources(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_level_student_id_fk FOREIGN KEY (organization_id, education_level, student_id) REFERENCES students(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_level_task_id_fk FOREIGN KEY (organization_id, education_level, task_id) REFERENCES tasks(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_resource_tenant_fk FOREIGN KEY (organization_id, resource_id) REFERENCES resources(organization_id, id);
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_student_tenant_fk FOREIGN KEY (organization_id, student_id) REFERENCES students(organization_id, id);
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_task_student_tenant_fk FOREIGN KEY (organization_id, task_id, student_id) REFERENCES tasks(organization_id, id, student_id);
ALTER TABLE public.completed_pages ADD CONSTRAINT completed_pages_pkey PRIMARY KEY (id);

ALTER TABLE public.exam_results ADD CONSTRAINT exam_results_subjects_check CHECK (((jsonb_typeof(subjects) = 'array'::text) AND (jsonb_array_length(subjects) = 6)));
ALTER TABLE public.exam_results ADD CONSTRAINT exam_results_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 160)));
ALTER TABLE public.exam_results ADD CONSTRAINT exam_results_level_student_id_fk FOREIGN KEY (organization_id, education_level, student_id) REFERENCES students(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.exam_results ADD CONSTRAINT exam_results_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE public.exam_results ADD CONSTRAINT exam_results_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(id);
ALTER TABLE public.exam_results ADD CONSTRAINT exam_results_pkey PRIMARY KEY (organization_id, student_id, date, title);

ALTER TABLE public.homework_write_requests ADD CONSTRAINT homework_write_requests_request_key_check CHECK (((length(request_key) >= 16) AND (length(request_key) <= 128)));
ALTER TABLE public.homework_write_requests ADD CONSTRAINT homework_write_requests_pkey PRIMARY KEY (organization_id, actor_id, operation, request_key);

ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_evidence_ref_check CHECK ((length(TRIM(BOTH FROM evidence_ref)) > 0));
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_mode_check CHECK ((mode = ANY (ARRAY['CONVERT'::text, 'HISTORICAL'::text])));
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_level_task_id_fk FOREIGN KEY (organization_id, education_level, task_id) REFERENCES tasks(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_task_id_fkey FOREIGN KEY (task_id) REFERENCES tasks(id);
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_pkey PRIMARY KEY (id);
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_education_level_key UNIQUE (organization_id, education_level, id);
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_organization_id_task_id_id_key UNIQUE (organization_id, task_id, id);
ALTER TABLE public.legacy_task_test_conversions ADD CONSTRAINT legacy_task_test_conversions_organization_id_task_id_plan_h_key UNIQUE (organization_id, task_id, plan_hash);

ALTER TABLE public.notifications ADD CONSTRAINT notifications_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE public.notifications ADD CONSTRAINT notifications_user_tenant_fk FOREIGN KEY (organization_id, user_id) REFERENCES users(organization_id, id);
ALTER TABLE public.notifications ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

ALTER TABLE public.organizations ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);

ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_check CHECK ((((start_page IS NULL) AND (end_page IS NULL)) OR ((start_page IS NOT NULL) AND (end_page IS NOT NULL) AND (start_page > 0) AND (end_page >= start_page))));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_check1 CHECK (((state <> 'PUBLISHED'::text) OR (NULLIF(TRIM(BOTH FROM evidence_ref), ''::text) IS NOT NULL)));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_question_count_check CHECK (((question_count >= 1) AND (question_count <= 10000)));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_revision_check CHECK ((revision > 0));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_state_check CHECK ((state = ANY (ARRAY['DRAFT'::text, 'PUBLISHED'::text, 'ARCHIVED'::text])));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_test_number_check CHECK (((test_number >= 1) AND (test_number <= 100000)));
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_level_resource_id_fk FOREIGN KEY (organization_id, education_level, resource_id) REFERENCES resources(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_level_resource_topic_id_fk FOREIGN KEY (organization_id, education_level, resource_topic_id) REFERENCES resource_topics(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_organization_id_resource_id_resource_topic__fkey FOREIGN KEY (organization_id, resource_id, resource_topic_id) REFERENCES resource_topics(organization_id, resource_id, id);
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_pkey PRIMARY KEY (id);
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_education_level_key UNIQUE (organization_id, education_level, id);
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_organization_id_resource_id_id_key UNIQUE (organization_id, resource_id, id);
ALTER TABLE public.resource_tests ADD CONSTRAINT resource_tests_organization_id_resource_id_resource_topic_i_key UNIQUE (organization_id, resource_id, resource_topic_id, test_number);

ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_code_check CHECK ((length(TRIM(BOTH FROM code)) > 0));
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_name_check CHECK ((length(TRIM(BOTH FROM name)) > 0));
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_level_resource_id_fk FOREIGN KEY (organization_id, education_level, resource_id) REFERENCES resources(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_organization_id_resource_id_fkey FOREIGN KEY (organization_id, resource_id) REFERENCES resources(organization_id, id);
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_pkey PRIMARY KEY (id);
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_education_level_key UNIQUE (organization_id, education_level, id);
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_organization_id_resource_id_code_key UNIQUE (organization_id, resource_id, code);
ALTER TABLE public.resource_units ADD CONSTRAINT resource_units_organization_id_resource_id_id_key UNIQUE (organization_id, resource_id, id);

ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignment_page_range_check CHECK ((((assigned_start_page IS NULL) AND (assigned_end_page IS NULL)) OR ((assigned_start_page IS NOT NULL) AND (assigned_end_page IS NOT NULL) AND (assigned_start_page >= 0) AND (assigned_end_page >= assigned_start_page))));
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignment_status_check CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'COMPLETED'::text, 'PAUSED'::text])));
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_assigner_tenant_fk FOREIGN KEY (organization_id, assigned_by) REFERENCES users(organization_id, id);
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_level_resource_id_fk FOREIGN KEY (organization_id, education_level, resource_id) REFERENCES resources(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_level_student_id_fk FOREIGN KEY (organization_id, education_level, student_id) REFERENCES students(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_level_teacher_id_fk FOREIGN KEY (organization_id, education_level, teacher_id) REFERENCES teachers(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_resource_tenant_fk FOREIGN KEY (organization_id, resource_id) REFERENCES resources(organization_id, id);
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_student_tenant_fk FOREIGN KEY (organization_id, student_id) REFERENCES students(organization_id, id);
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_teacher_tenant_fk FOREIGN KEY (organization_id, teacher_id) REFERENCES teachers(organization_id, id);
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_pkey PRIMARY KEY (id);
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_education_level_key UNIQUE (organization_id, education_level, id);
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_organization_id_id_key UNIQUE (organization_id, id);
ALTER TABLE public.student_resource_assignments ADD CONSTRAINT student_resource_assignments_organization_id_id_student_id__key UNIQUE (organization_id, id, student_id, resource_id);

ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_check CHECK ((((correct_count IS NULL) AND (incorrect_count IS NULL) AND (blank_count IS NULL)) OR ((correct_count IS NOT NULL) AND (incorrect_count IS NOT NULL) AND (blank_count IS NOT NULL) AND (correct_count >= 0) AND (incorrect_count >= 0) AND (blank_count >= 0))));
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_revision_check CHECK ((revision > 0));
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_source_check CHECK ((source = ANY (ARRAY['STUDENT_SUBMISSION'::text, 'LEGACY_EVIDENCE'::text])));
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_level_study_record_id_fk FOREIGN KEY (organization_id, education_level, study_record_id) REFERENCES study_records(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_level_task_test_id_fk FOREIGN KEY (organization_id, education_level, task_test_id) REFERENCES task_tests(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_organization_id_study_record_id_task_fkey FOREIGN KEY (organization_id, study_record_id, task_id, student_id) REFERENCES study_records(organization_id, id, task_id, student_id);
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_organization_id_task_id_student_id_t_fkey FOREIGN KEY (organization_id, task_id, student_id, task_test_id) REFERENCES task_tests(organization_id, task_id, student_id, id);
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_pkey PRIMARY KEY (organization_id, task_test_id);
ALTER TABLE public.student_test_progress ADD CONSTRAINT student_test_progress_organization_id_study_record_id_key UNIQUE (organization_id, study_record_id);

ALTER TABLE public.students ADD CONSTRAINT students_class_tenant_fk FOREIGN KEY (organization_id, class_id) REFERENCES classes(organization_id, id);
ALTER TABLE public.students ADD CONSTRAINT students_level_class_id_fk FOREIGN KEY (organization_id, education_level, class_id) REFERENCES classes(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.students ADD CONSTRAINT students_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE public.students ADD CONSTRAINT students_user_tenant_fk FOREIGN KEY (organization_id, user_id) REFERENCES users(organization_id, id);
ALTER TABLE public.students ADD CONSTRAINT students_pkey PRIMARY KEY (id);
ALTER TABLE public.students ADD CONSTRAINT students_education_level_key UNIQUE (organization_id, education_level, id);
ALTER TABLE public.students ADD CONSTRAINT students_organization_id_id_key UNIQUE (organization_id, id);

ALTER TABLE public.study_records ADD CONSTRAINT study_records_page_range_check CHECK (((start_page IS NULL) OR (end_page IS NULL) OR (end_page >= start_page)));
ALTER TABLE public.study_records ADD CONSTRAINT study_records_level_resource_id_fk FOREIGN KEY (organization_id, education_level, resource_id) REFERENCES resources(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.study_records ADD CONSTRAINT study_records_level_student_id_fk FOREIGN KEY (organization_id, education_level, student_id) REFERENCES students(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.study_records ADD CONSTRAINT study_records_level_subject_id_fk FOREIGN KEY (organization_id, education_level, subject_id) REFERENCES subjects(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.study_records ADD CONSTRAINT study_records_level_task_id_fk FOREIGN KEY (organization_id, education_level, task_id) REFERENCES tasks(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.study_records ADD CONSTRAINT study_records_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE public.study_records ADD CONSTRAINT study_records_resource_tenant_fk FOREIGN KEY (organization_id, resource_id) REFERENCES resources(organization_id, id);
ALTER TABLE public.study_records ADD CONSTRAINT study_records_student_tenant_fk FOREIGN KEY (organization_id, student_id) REFERENCES students(organization_id, id);
ALTER TABLE public.study_records ADD CONSTRAINT study_records_task_student_tenant_fk FOREIGN KEY (organization_id, task_id, student_id) REFERENCES tasks(organization_id, id, student_id);
ALTER TABLE public.study_records ADD CONSTRAINT test_homework_study_subject_fk FOREIGN KEY (organization_id, subject_id) REFERENCES subjects(organization_id, id) NOT VALID;
ALTER TABLE public.study_records ADD CONSTRAINT study_records_pkey PRIMARY KEY (id);
ALTER TABLE public.study_records ADD CONSTRAINT study_records_education_level_key UNIQUE (organization_id, education_level, id);
ALTER TABLE public.study_records ADD CONSTRAINT test_homework_study_scope UNIQUE (organization_id, id, task_id, student_id);

ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_check CHECK (((origin <> 'LEGACY_REVIEWED'::text) OR (conversion_id IS NOT NULL)));
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_origin_check CHECK ((origin = ANY (ARRAY['ASSIGNED'::text, 'LEGACY_REVIEWED'::text])));
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_question_count_check CHECK (((question_count >= 1) AND (question_count <= 10000)));
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_snapshot_check CHECK ((jsonb_typeof(snapshot) = 'object'::text));
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_sort_order_check CHECK ((sort_order > 0));
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_level_conversion_id_fk FOREIGN KEY (organization_id, education_level, conversion_id) REFERENCES legacy_task_test_conversions(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_level_resource_test_id_fk FOREIGN KEY (organization_id, education_level, resource_test_id) REFERENCES resource_tests(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_level_task_id_fk FOREIGN KEY (organization_id, education_level, task_id) REFERENCES tasks(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_organization_id_resource_id_resource_test_id_fkey FOREIGN KEY (organization_id, resource_id, resource_test_id) REFERENCES resource_tests(organization_id, resource_id, id);
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_organization_id_task_id_conversion_id_fkey FOREIGN KEY (organization_id, task_id, conversion_id) REFERENCES legacy_task_test_conversions(organization_id, task_id, id);
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_organization_id_task_id_student_id_resource_id_fkey FOREIGN KEY (organization_id, task_id, student_id, resource_id) REFERENCES tasks(organization_id, id, student_id, resource_id);
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_pkey PRIMARY KEY (id);
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_education_level_key UNIQUE (organization_id, education_level, id);
ALTER TABLE public.task_tests ADD CONSTRAINT task_tests_organization_id_task_id_student_id_id_key UNIQUE (organization_id, task_id, student_id, id);

ALTER TABLE public.tasks ADD CONSTRAINT tasks_assignment_batch_kind_check CHECK ((((class_assignment_batch_id IS NULL) OR (assignment_kind = 'CLASS'::text)) AND ((assignment_kind IS DISTINCT FROM 'CLASS'::text) OR (class_assignment_batch_id IS NOT NULL)) AND ((assignment_kind IS DISTINCT FROM 'MAKEUP'::text) OR (class_assignment_batch_id IS NULL))));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_assignment_kind_check CHECK (((assignment_kind IS NULL) OR (assignment_kind = ANY (ARRAY['CLASS'::text, 'INDIVIDUAL'::text, 'MAKEUP'::text]))));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_due_date_check CHECK (((due_date IS NULL) OR (due_date >= task_date)));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_page_range_check CHECK (((start_page IS NULL) OR (end_page IS NULL) OR (end_page >= start_page)));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_status_check CHECK ((status = ANY (ARRAY['PLANNED'::text, 'IN_PROGRESS'::text, 'COMPLETED'::text, 'LATE_COMPLETED'::text, 'INCOMPLETE'::text, 'OVERDUE'::text])));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_type_check CHECK (((task_type = 'TEST_TARGET'::text) OR (task_type = ANY (ARRAY['QUESTION_TARGET'::text, 'PAGE_TARGET'::text, 'DURATION_TARGET'::text, 'PERCENT_TARGET'::text, 'TOPIC_TARGET'::text, 'FREE_TASK'::text]))));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_verification_status_check CHECK ((verification_status = ANY (ARRAY['PENDING'::text, 'VERIFIED'::text, 'REJECTED'::text])));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_class_assignment_batch_fk FOREIGN KEY (class_assignment_batch_id, organization_id) REFERENCES class_task_assignment_batches(id, organization_id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_level_class_assignment_batch_id_fk FOREIGN KEY (organization_id, education_level, class_assignment_batch_id) REFERENCES class_task_assignment_batches(organization_id, education_level, id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_level_resource_id_fk FOREIGN KEY (organization_id, education_level, resource_id) REFERENCES resources(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_level_resource_topic_id_fk FOREIGN KEY (organization_id, education_level, resource_topic_id) REFERENCES resource_topics(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_level_student_id_fk FOREIGN KEY (organization_id, education_level, student_id) REFERENCES students(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_level_subject_id_fk FOREIGN KEY (organization_id, education_level, subject_id) REFERENCES subjects(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_level_teacher_id_fk FOREIGN KEY (organization_id, education_level, teacher_id) REFERENCES teachers(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_level_weekly_plan_id_fk FOREIGN KEY (organization_id, education_level, weekly_plan_id) REFERENCES weekly_plans(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_resource_tenant_fk FOREIGN KEY (organization_id, resource_id) REFERENCES resources(organization_id, id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_resource_topic_tenant_fk FOREIGN KEY (organization_id, resource_topic_id) REFERENCES resource_topics(organization_id, id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_student_tenant_fk FOREIGN KEY (organization_id, student_id) REFERENCES students(organization_id, id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_subject_tenant_fk FOREIGN KEY (organization_id, subject_id) REFERENCES subjects(organization_id, id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_teacher_tenant_fk FOREIGN KEY (organization_id, teacher_id) REFERENCES teachers(organization_id, id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_verified_by_tenant_fk FOREIGN KEY (organization_id, verified_by) REFERENCES users(organization_id, id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_weekly_plan_student_tenant_fk FOREIGN KEY (organization_id, weekly_plan_id, student_id) REFERENCES weekly_plans(organization_id, id, student_id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_education_level_key UNIQUE (organization_id, education_level, id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_organization_id_id_student_id_key UNIQUE (organization_id, id, student_id);
ALTER TABLE public.tasks ADD CONSTRAINT test_homework_tasks_scope UNIQUE (organization_id, id, student_id, resource_id);

ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_assigner_tenant_fk FOREIGN KEY (organization_id, assigned_by) REFERENCES users(organization_id, id);
ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_level_resource_id_fk FOREIGN KEY (organization_id, education_level, resource_id) REFERENCES resources(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_level_teacher_id_fk FOREIGN KEY (organization_id, education_level, teacher_id) REFERENCES teachers(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_resource_tenant_fk FOREIGN KEY (organization_id, resource_id) REFERENCES resources(organization_id, id);
ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_teacher_tenant_fk FOREIGN KEY (organization_id, teacher_id) REFERENCES teachers(organization_id, id);
ALTER TABLE public.teacher_resource_assignments ADD CONSTRAINT teacher_resource_assignments_pkey PRIMARY KEY (id);

ALTER TABLE public.teachers ADD CONSTRAINT teachers_level_branch_subject_id_fk FOREIGN KEY (organization_id, education_level, branch_subject_id) REFERENCES subjects(organization_id, education_level, id) DEFERRABLE;
ALTER TABLE public.teachers ADD CONSTRAINT teachers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE public.teachers ADD CONSTRAINT teachers_subject_tenant_fk FOREIGN KEY (organization_id, branch_subject_id) REFERENCES subjects(organization_id, id);
ALTER TABLE public.teachers ADD CONSTRAINT teachers_user_tenant_fk FOREIGN KEY (organization_id, user_id) REFERENCES users(organization_id, id);
ALTER TABLE public.teachers ADD CONSTRAINT teachers_pkey PRIMARY KEY (id);
ALTER TABLE public.teachers ADD CONSTRAINT teachers_education_level_key UNIQUE (organization_id, education_level, id);
ALTER TABLE public.teachers ADD CONSTRAINT teachers_organization_id_id_key UNIQUE (organization_id, id);

ALTER TABLE public.user_education_level_access ADD CONSTRAINT user_education_level_access_organization_id_granted_by_fkey FOREIGN KEY (organization_id, granted_by) REFERENCES users(organization_id, id);
ALTER TABLE public.user_education_level_access ADD CONSTRAINT user_education_level_access_organization_id_user_id_fkey FOREIGN KEY (organization_id, user_id) REFERENCES users(organization_id, id) ON DELETE CASCADE;
ALTER TABLE public.user_education_level_access ADD CONSTRAINT user_education_level_access_pkey PRIMARY KEY (organization_id, user_id, education_level);

ALTER TABLE education_private.account_access_audit ADD CONSTRAINT account_access_audit_pkey PRIMARY KEY (id);

ROLLBACK;
