-- Salt okunur referans arşivi. Otomatik kurulum için kullanmayın.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;

CREATE POLICY education_assessment_insert ON public.class_resource_assignments AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_runtime_select ON public.class_resource_assignments AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_runtime_select ON public.completed_pages AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_runtime_select ON public.exam_results AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_assessment_insert ON public.homework_write_requests AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_assessment_update ON public.homework_write_requests AS PERMISSIVE FOR UPDATE TO lgs_education_runtime USING ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level()))) WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_runtime_select ON public.homework_write_requests AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_assessment_insert ON public.legacy_task_test_conversions AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_assessment_update ON public.legacy_task_test_conversions AS PERMISSIVE FOR UPDATE TO lgs_education_runtime USING ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level()))) WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_runtime_select ON public.legacy_task_test_conversions AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_assessment_insert ON public.resource_tests AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_assessment_update ON public.resource_tests AS PERMISSIVE FOR UPDATE TO lgs_education_runtime USING ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level()))) WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_runtime_select ON public.resource_tests AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_assessment_insert ON public.resource_units AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_assessment_update ON public.resource_units AS PERMISSIVE FOR UPDATE TO lgs_education_runtime USING ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level()))) WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_runtime_select ON public.resource_units AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_runtime_select ON public.student_resource_assignments AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_assessment_insert ON public.student_test_progress AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_assessment_update ON public.student_test_progress AS PERMISSIVE FOR UPDATE TO lgs_education_runtime USING ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level()))) WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_runtime_select ON public.student_test_progress AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_assessment_lock ON public.students AS PERMISSIVE FOR UPDATE TO lgs_education_runtime USING ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level()))) WITH CHECK (false);
CREATE POLICY education_directory_insert ON public.students AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK (education_private.can_write_directory_row(organization_id, education_level));
CREATE POLICY education_directory_update ON public.students AS PERMISSIVE FOR UPDATE TO lgs_education_runtime USING (education_private.can_write_directory_row(organization_id, education_level)) WITH CHECK (education_private.can_write_directory_row(organization_id, education_level));
CREATE POLICY education_runtime_select ON public.students AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_assessment_insert ON public.study_records AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_assessment_update ON public.study_records AS PERMISSIVE FOR UPDATE TO lgs_education_runtime USING ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level()))) WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_runtime_select ON public.study_records AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_assessment_insert ON public.task_tests AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_assessment_update ON public.task_tests AS PERMISSIVE FOR UPDATE TO lgs_education_runtime USING ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level()))) WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_runtime_select ON public.task_tests AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_assessment_insert ON public.tasks AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_assessment_update ON public.tasks AS PERMISSIVE FOR UPDATE TO lgs_education_runtime USING ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level()))) WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_runtime_select ON public.tasks AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_runtime_select ON public.teacher_resource_assignments AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

CREATE POLICY education_assessment_insert ON public.teachers AS PERMISSIVE FOR INSERT TO lgs_education_runtime WITH CHECK ((education_private.assessment_row_allowed(organization_id) AND (education_level = education_private.assessment_write_level())));
CREATE POLICY education_runtime_select ON public.teachers AS PERMISSIVE FOR SELECT TO lgs_education_runtime USING (((organization_id = ( SELECT education_private.request_claim('lgs_organization_id'::text) AS request_claim)) AND (education_level = ( SELECT
        CASE education_private.request_claim('lgs_education_level'::text)
            WHEN 'MIDDLE_SCHOOL'::text THEN 'MIDDLE_SCHOOL'::education_level
            WHEN 'HIGH_SCHOOL'::text THEN 'HIGH_SCHOOL'::education_level
            ELSE NULL::education_level
        END AS "case")) AND ( SELECT education_private.has_education_access() AS has_education_access)));

ROLLBACK;
