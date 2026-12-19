-- Salt okunur referans arşivi. Otomatik kurulum için kullanmayın.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;

CREATE UNIQUE INDEX class_resource_assignments_active_class_resource_uidx ON public.class_resource_assignments USING btree (organization_id, class_id, resource_id) WHERE (is_active = true);
CREATE INDEX class_resource_assignments_class_idx ON public.class_resource_assignments USING btree (class_id) WHERE (is_active = true);
CREATE INDEX class_resource_assignments_resource_idx ON public.class_resource_assignments USING btree (resource_id) WHERE (is_active = true);

CREATE INDEX completed_pages_student_resource_idx ON public.completed_pages USING btree (organization_id, student_id, resource_id);
CREATE UNIQUE INDEX completed_pages_unique ON public.completed_pages USING btree (organization_id, assignment_id, page_number);

CREATE UNIQUE INDEX test_homework_active_conversion_idx ON public.legacy_task_test_conversions USING btree (organization_id, task_id) WHERE (reverted_at IS NULL);

CREATE INDEX notifications_user_idx ON public.notifications USING btree (organization_id, user_id, is_read, created_at DESC);

CREATE UNIQUE INDEX student_resource_active_unique_idx ON public.student_resource_assignments USING btree (organization_id, student_id, resource_id) WHERE (is_active = true);
CREATE INDEX student_resource_resource_idx ON public.student_resource_assignments USING btree (organization_id, resource_id, is_active);
CREATE INDEX student_resource_student_idx ON public.student_resource_assignments USING btree (organization_id, student_id, is_active);

CREATE INDEX test_homework_progress_task_idx ON public.student_test_progress USING btree (organization_id, task_id, student_id);

CREATE UNIQUE INDEX students_active_org_student_number_unique ON public.students USING btree (organization_id, lower(btrim(student_number))) WHERE ((is_active = true) AND (student_number IS NOT NULL) AND (btrim(student_number) <> ''::text));
CREATE INDEX students_class_idx ON public.students USING btree (class_id);
CREATE INDEX students_org_idx ON public.students USING btree (organization_id);

CREATE INDEX study_records_student_date_idx ON public.study_records USING btree (organization_id, student_id, studied_on);
CREATE INDEX test_homework_study_subject_idx ON public.study_records USING btree (organization_id, subject_id);

CREATE UNIQUE INDEX test_homework_active_order_idx ON public.task_tests USING btree (organization_id, task_id, sort_order) WHERE (inactive_at IS NULL);
CREATE UNIQUE INDEX test_homework_active_test_idx ON public.task_tests USING btree (organization_id, task_id, resource_test_id) WHERE (inactive_at IS NULL);
CREATE INDEX test_homework_catalog_reference_idx ON public.task_tests USING btree (organization_id, resource_id, resource_test_id);

CREATE INDEX tasks_active_page_assignment_lookup_idx ON public.tasks USING btree (organization_id, student_id, resource_id, start_page, end_page) WHERE ((is_deleted = false) AND (resource_id IS NOT NULL) AND (start_page IS NOT NULL) AND (end_page IS NOT NULL));
CREATE INDEX tasks_class_assignment_batch_lookup_idx ON public.tasks USING btree (organization_id, class_assignment_batch_id) WHERE (class_assignment_batch_id IS NOT NULL);
CREATE INDEX tasks_due_date_idx ON public.tasks USING btree (organization_id, due_date);
CREATE INDEX tasks_student_status_idx ON public.tasks USING btree (organization_id, student_id, status);
CREATE INDEX tasks_teacher_idx ON public.tasks USING btree (organization_id, teacher_id);

CREATE INDEX teachers_org_idx ON public.teachers USING btree (organization_id);
CREATE INDEX teachers_subject_idx ON public.teachers USING btree (branch_subject_id);

ROLLBACK;
