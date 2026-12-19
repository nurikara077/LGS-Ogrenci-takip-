-- Salt okunur referans arşivi. Otomatik kurulum için kullanmayın.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;

CREATE TRIGGER protect_high_school_assessment BEFORE INSERT OR DELETE OR UPDATE ON public.class_resource_assignments FOR EACH ROW EXECUTE FUNCTION education_private.protect_high_school_assessments();

CREATE TRIGGER protect_high_school_assessment BEFORE INSERT OR DELETE OR UPDATE ON public.homework_write_requests FOR EACH ROW EXECUTE FUNCTION education_private.protect_high_school_assessments();

CREATE TRIGGER protect_high_school_assessment BEFORE INSERT OR DELETE OR UPDATE ON public.legacy_task_test_conversions FOR EACH ROW EXECUTE FUNCTION education_private.protect_high_school_assessments();

CREATE TRIGGER protect_high_school_assessment BEFORE INSERT OR DELETE OR UPDATE ON public.resource_tests FOR EACH ROW EXECUTE FUNCTION education_private.protect_high_school_assessments();

CREATE TRIGGER protect_high_school_assessment BEFORE INSERT OR DELETE OR UPDATE ON public.resource_units FOR EACH ROW EXECUTE FUNCTION education_private.protect_high_school_assessments();

CREATE TRIGGER protect_high_school_assessment BEFORE INSERT OR DELETE OR UPDATE ON public.student_test_progress FOR EACH ROW EXECUTE FUNCTION education_private.protect_high_school_assessments();

CREATE TRIGGER students_track_class_membership AFTER INSERT OR UPDATE OF class_id ON public.students FOR EACH ROW EXECUTE FUNCTION track_student_class_membership();

CREATE TRIGGER protect_high_school_assessment BEFORE INSERT OR DELETE OR UPDATE ON public.study_records FOR EACH ROW EXECUTE FUNCTION education_private.protect_high_school_assessments();
CREATE TRIGGER test_homework_guard_study_records BEFORE INSERT OR UPDATE ON public.study_records FOR EACH ROW EXECUTE FUNCTION test_homework_guard_study_records();

CREATE TRIGGER protect_high_school_assessment BEFORE INSERT OR DELETE OR UPDATE ON public.task_tests FOR EACH ROW EXECUTE FUNCTION education_private.protect_high_school_assessments();

CREATE TRIGGER protect_high_school_assessment BEFORE INSERT OR DELETE OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION education_private.protect_high_school_assessments();
CREATE TRIGGER tasks_guard_page_assignment_overlap BEFORE INSERT OR UPDATE OF organization_id, student_id, resource_id, start_page, end_page, is_deleted ON public.tasks FOR EACH ROW EXECUTE FUNCTION guard_task_page_assignment_overlap();
CREATE TRIGGER test_homework_guard_tasks BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION test_homework_guard_tasks();

CREATE TRIGGER protect_high_school_assessment BEFORE INSERT OR DELETE OR UPDATE ON public.teachers FOR EACH ROW EXECUTE FUNCTION education_private.protect_high_school_assessments();

ROLLBACK;
