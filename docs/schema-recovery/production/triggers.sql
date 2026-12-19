-- Salt okunur referans arşivi. Otomatik kurulum için kullanmayın.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;

CREATE TRIGGER auth_credentials_set_updated_at BEFORE UPDATE ON public.auth_credentials FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER organizations_set_updated_at BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER student_resource_assignments_set_updated_at BEFORE UPDATE ON public.student_resource_assignments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER students_set_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER students_track_class_membership AFTER INSERT OR UPDATE OF class_id ON public.students FOR EACH ROW EXECUTE FUNCTION track_student_class_membership();

CREATE TRIGGER study_records_set_updated_at BEFORE UPDATE ON public.study_records FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER test_homework_guard_study_records BEFORE INSERT OR UPDATE ON public.study_records FOR EACH ROW EXECUTE FUNCTION test_homework_guard_study_records();

CREATE TRIGGER tasks_guard_page_assignment_overlap BEFORE INSERT OR UPDATE OF organization_id, student_id, resource_id, start_page, end_page, is_deleted ON public.tasks FOR EACH ROW EXECUTE FUNCTION guard_task_page_assignment_overlap();
CREATE TRIGGER tasks_set_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER test_homework_guard_tasks BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION test_homework_guard_tasks();

CREATE TRIGGER teacher_resource_assignments_set_updated_at BEFORE UPDATE ON public.teacher_resource_assignments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER teachers_set_updated_at BEFORE UPDATE ON public.teachers FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ROLLBACK;
