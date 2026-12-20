BEGIN;
DO $approval$ BEGIN
 IF current_setting('lgs.release_approved',true) IS DISTINCT FROM 'confirmed'
 OR current_setting('lgs.restore_verified',true) IS DISTINCT FROM 'confirmed'
 THEN RAISE EXCEPTION 'RELEASE_NOT_APPROVED'; END IF;
END $approval$;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='120s';
SET LOCAL search_path=pg_catalog,public;
SET LOCAL row_security=off;
SET LOCAL timezone='UTC';
SET LOCAL datestyle='ISO, YMD';
DO $gate$
BEGIN
 IF current_setting('lgs.middle_only',true) IS DISTINCT FROM 'confirmed'
 OR to_regnamespace('education_private') IS NOT NULL
 OR to_regtype('public.education_level') IS NOT NULL
 OR to_regclass('public.auth_sessions') IS NOT NULL
 THEN RAISE EXCEPTION 'REVIEW_TARGET_AND_SCOPE'; END IF;
END $gate$;

LOCK TABLE public.class_resource_assignments, public.class_task_assignment_batches, public.class_task_assignment_requests, public.classes, public.completed_pages, public.exam_result_import_rows, public.exam_result_imports, public.exam_result_preview_token_uses, public.homework_write_requests, public.legacy_task_test_conversions, public.notifications, public.organizations, public.resource_tests, public.resource_topics, public.resource_units, public.resources, public.student_class_memberships, public.student_exam_results, public.student_resource_assignments, public.student_test_progress, public.students, public.study_records, public.subjects, public.task_tests, public.tasks, public.teacher_class_relations, public.teacher_resource_assignments, public.teacher_student_relations, public.teachers, public.users, public.weekly_plans IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE release_scope(name text PRIMARY KEY, scoped boolean) ON COMMIT DROP;
INSERT INTO release_scope VALUES ('class_resource_assignments',true), ('class_task_assignment_batches',true), ('class_task_assignment_requests',true), ('classes',true), ('completed_pages',true), ('exam_result_import_rows',true), ('exam_result_imports',true), ('exam_result_preview_token_uses',true), ('homework_write_requests',true), ('legacy_task_test_conversions',true), ('notifications',true), ('organizations',false), ('resource_tests',true), ('resource_topics',true), ('resource_units',true), ('resources',true), ('student_class_memberships',true), ('student_exam_results',true), ('student_resource_assignments',true), ('student_test_progress',true), ('students',true), ('study_records',true), ('subjects',true), ('task_tests',true), ('tasks',true), ('teacher_class_relations',true), ('teacher_resource_assignments',true), ('teacher_student_relations',true), ('teachers',true), ('users',false), ('weekly_plans',true);

-- Compare the multiset of original row digests. No rows leave the transaction.
CREATE TEMP TABLE release_baseline(rel text, digest bytea) ON COMMIT DROP;
DO $before$
DECLARE item record;
BEGIN
 FOR item IN SELECT * FROM pg_temp.release_scope LOOP
   IF NOT EXISTS (SELECT FROM pg_class WHERE oid=format('public.%I',item.name)::regclass
                  AND relkind='r' AND relrowsecurity) THEN
     RAISE EXCEPTION 'REVIEW_RLS %',item.name;
   END IF;
   EXECUTE format('INSERT INTO pg_temp.release_baseline
     SELECT %L, sha256(convert_to(to_jsonb(v)::text,''UTF8'')) FROM public.%I v',item.name,item.name);
 END LOOP;
END $before$;
CREATE INDEX ON release_baseline(rel,digest);

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '60s';
SET LOCAL row_security = off;
SET LOCAL search_path = pg_catalog, public;
LOCK TABLE public.classes, public.teachers, public.students, public.subjects,
 public.weekly_plans, public.tasks, public.study_records IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
 IF to_regclass('public.auth_sessions') IS NOT NULL THEN RAISE EXCEPTION 'REVIEW_EXISTING_SESSIONS' USING ERRCODE='42P07'; END IF;
 IF current_setting('lgs.middle_only',true) IS DISTINCT FROM 'confirmed'
 OR EXISTS (SELECT FROM public.classes WHERE grade_level IS NULL OR grade_level::text NOT IN ('5','6','7','8'))
 THEN RAISE EXCEPTION 'LGS_SCOPE_UNCONFIRMED'; END IF;
 IF EXISTS (SELECT FROM public.students s WHERE NOT EXISTS (SELECT FROM public.classes c WHERE c.id=s.class_id AND c.organization_id=s.organization_id))
 AND current_setting('lgs.unassigned_reviewed',true) IS DISTINCT FROM 'confirmed'
 THEN RAISE EXCEPTION 'REVIEW_UNASSIGNED_STUDENTS'; END IF;
 IF EXISTS (SELECT FROM public.weekly_plans p
 LEFT JOIN public.students s ON s.id=p.student_id AND s.organization_id=p.organization_id
 LEFT JOIN public.teachers t ON t.id=p.teacher_id AND t.organization_id=p.organization_id
 WHERE t.id IS NULL OR s.id IS NULL OR p.week_end_date IS NULL OR p.week_end_date<p.week_start_date)
 OR EXISTS (SELECT FROM public.tasks t WHERE weekly_plan_id IS NOT NULL AND NOT EXISTS
 (SELECT FROM public.weekly_plans p WHERE p.id=t.weekly_plan_id AND p.organization_id=t.organization_id AND p.student_id=t.student_id))
 THEN RAISE EXCEPTION 'PLAN_LINK_OR_DATE_INVALID'; END IF;
 IF NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.weekly_plans'::regclass
 AND tgname='weekly_plans_set_updated_at' AND tgenabled='O')
 OR EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.weekly_plans'::regclass AND NOT tgisinternal
 AND tgname<>'weekly_plans_set_updated_at' AND tgtype & 16 <> 0)
 THEN RAISE EXCEPTION 'REVIEW_PLAN_TRIGGERS'; END IF;
END $$;
CREATE TEMP TABLE original_plans ON COMMIT DROP AS SELECT * FROM public.weekly_plans;
CREATE TABLE public.auth_sessions (
  session_id uuid PRIMARY KEY,
  user_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_sessions_expiry_after_creation CHECK (expires_at > created_at)
);

CREATE INDEX auth_sessions_expires_at_idx ON public.auth_sessions (expires_at);

ALTER TABLE public.auth_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.auth_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.auth_sessions TO service_role;
ALTER TABLE public.weekly_plans
 ALTER id SET DEFAULT gen_random_uuid()::text,
 ADD start_date date, ADD end_date date, ADD created_by_teacher_id text,
 ADD title text NOT NULL DEFAULT '';
ALTER TABLE public.weekly_plans DISABLE TRIGGER weekly_plans_set_updated_at;
UPDATE public.weekly_plans SET start_date=week_start_date,end_date=week_end_date,created_by_teacher_id=teacher_id;
ALTER TABLE public.weekly_plans ENABLE TRIGGER weekly_plans_set_updated_at;
ALTER TABLE public.weekly_plans ALTER start_date SET NOT NULL, ALTER end_date SET NOT NULL,
 ADD CHECK (end_date>=start_date);
CREATE FUNCTION public.sync_lgs_plan() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE org text;
BEGIN
 SELECT organization_id INTO STRICT org FROM public.students WHERE id=NEW.student_id;
 NEW.organization_id:=coalesce(NEW.organization_id,org);
 IF TG_OP='INSERT' THEN
   NEW.start_date:=coalesce(NEW.start_date,NEW.week_start_date);
   NEW.week_start_date:=coalesce(NEW.week_start_date,NEW.start_date);
 ELSIF NEW.start_date IS NOT DISTINCT FROM OLD.start_date THEN
   NEW.start_date:=NEW.week_start_date;
 ELSIF NEW.week_start_date IS NOT DISTINCT FROM OLD.week_start_date THEN
   NEW.week_start_date:=NEW.start_date;
 END IF;
 IF NEW.start_date IS DISTINCT FROM NEW.week_start_date THEN RAISE EXCEPTION 'PLAN_CONFLICT_start_date'; END IF;
 IF TG_OP='INSERT' THEN
   NEW.end_date:=coalesce(NEW.end_date,NEW.week_end_date);
   NEW.week_end_date:=coalesce(NEW.week_end_date,NEW.end_date);
 ELSIF NEW.end_date IS NOT DISTINCT FROM OLD.end_date THEN
   NEW.end_date:=NEW.week_end_date;
 ELSIF NEW.week_end_date IS NOT DISTINCT FROM OLD.week_end_date THEN
   NEW.week_end_date:=NEW.end_date;
 END IF;
 IF NEW.end_date IS DISTINCT FROM NEW.week_end_date THEN RAISE EXCEPTION 'PLAN_CONFLICT_end_date'; END IF;
 IF TG_OP='INSERT' THEN
   NEW.created_by_teacher_id:=coalesce(NEW.created_by_teacher_id,NEW.teacher_id);
   NEW.teacher_id:=coalesce(NEW.teacher_id,NEW.created_by_teacher_id);
 ELSIF NEW.created_by_teacher_id IS NOT DISTINCT FROM OLD.created_by_teacher_id THEN
   NEW.created_by_teacher_id:=NEW.teacher_id;
 ELSIF NEW.teacher_id IS NOT DISTINCT FROM OLD.teacher_id THEN
   NEW.teacher_id:=NEW.created_by_teacher_id;
 END IF;
 IF NEW.created_by_teacher_id IS DISTINCT FROM NEW.teacher_id THEN RAISE EXCEPTION 'PLAN_CONFLICT_created_by_teacher_id'; END IF;
 IF NEW.organization_id IS DISTINCT FROM org OR (NEW.teacher_id IS NOT NULL AND NOT EXISTS
 (SELECT FROM public.teachers WHERE id=NEW.teacher_id AND organization_id=org))
 OR EXISTS (SELECT FROM public.tasks WHERE weekly_plan_id=NEW.id AND
 (student_id IS DISTINCT FROM NEW.student_id OR organization_id IS DISTINCT FROM org))
 THEN RAISE EXCEPTION 'PLAN_SCOPE_INVALID'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sync_lgs_plan BEFORE INSERT OR UPDATE ON public.weekly_plans
FOR EACH ROW EXECUTE FUNCTION public.sync_lgs_plan();
CREATE TYPE public.education_level AS ENUM ('MIDDLE_SCHOOL','HIGH_SCHOOL');
ALTER TABLE public.students ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.subjects ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.tasks ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
CREATE FUNCTION public.guard_lgs_page_submission() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.organization_id,NEW.student_id,NEW.task_id,NEW.start_page,NEW.end_page,NEW.is_deleted)
    IS NOT DISTINCT FROM (OLD.organization_id,OLD.student_id,OLD.task_id,OLD.start_page,OLD.end_page,OLD.is_deleted) THEN
    RETURN NEW;
  END IF;
  IF NEW.task_id IS NULL OR NEW.is_deleted OR NEW.start_page IS NULL OR NEW.end_page IS NULL THEN
    RETURN NEW;
  END IF;
  PERFORM 1 FROM public.tasks t
    WHERE t.id = NEW.task_id AND t.organization_id = NEW.organization_id
      AND t.student_id = NEW.student_id AND t.education_level = 'MIDDLE_SCHOOL'
      AND t.task_type IN ('PAGE_TARGET','TOPIC_TARGET')
      AND t.verification_status IS DISTINCT FROM 'REJECTED'
      AND t.start_page IS NOT NULL AND t.end_page IS NOT NULL
    FOR UPDATE;
  IF FOUND AND EXISTS (
    SELECT 1 FROM public.study_records r
    WHERE r.organization_id = NEW.organization_id AND r.student_id = NEW.student_id
      AND r.task_id = NEW.task_id AND NOT r.is_deleted AND r.id <> NEW.id
      AND r.start_page <= NEW.end_page AND r.end_page >= NEW.start_page
  ) THEN
    RAISE EXCEPTION 'LGS_PAGE_OVERLAP' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER lgs_page_submission_guard
BEFORE INSERT OR UPDATE OF start_page,end_page,task_id,is_deleted,organization_id,student_id ON public.study_records
FOR EACH ROW EXECUTE FUNCTION public.guard_lgs_page_submission();
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_temp.original_plans o FULL JOIN public.weekly_plans p USING(id)
 WHERE to_jsonb(o) IS DISTINCT FROM (to_jsonb(p)-ARRAY['start_date','end_date','created_by_teacher_id','title'])
 OR p.start_date<>p.week_start_date OR p.end_date<>p.week_end_date OR p.created_by_teacher_id<>p.teacher_id)
 THEN RAISE EXCEPTION 'PLAN_DATA_CHANGED'; END IF;
END $$;

-- After phase 1 only. No access grants or high-school activation.

SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
SET LOCAL search_path=pg_catalog,public;
DO $$
BEGIN
 IF current_setting('lgs.middle_only',true) IS DISTINCT FROM 'confirmed'
 OR to_regprocedure('public.sync_lgs_plan()') IS NULL
 OR EXISTS (SELECT FROM public.students WHERE education_level IS DISTINCT FROM 'MIDDLE_SCHOOL')
 THEN RAISE EXCEPTION 'PHASE_ONE_REQUIRED'; END IF;
END $$;

ALTER TABLE public.class_resource_assignments ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.class_task_assignment_batches ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.class_task_assignment_requests ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.classes ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.completed_pages ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.exam_result_import_rows ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.exam_result_imports ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.exam_result_preview_token_uses ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.homework_write_requests ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.legacy_task_test_conversions ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.notifications ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.resource_tests ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.resource_topics ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.resource_units ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.resources ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.student_class_memberships ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.student_exam_results ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.student_resource_assignments ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.student_test_progress ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.study_records ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.task_tests ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.teacher_class_relations ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.teacher_resource_assignments ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.teacher_student_relations ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.teachers ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.weekly_plans ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');

ALTER TABLE public.users ADD CONSTRAINT users_phase2_org_id UNIQUE(organization_id,id);
CREATE TABLE public.user_education_level_access (
 organization_id text NOT NULL, user_id text NOT NULL,
 education_level public.education_level NOT NULL CHECK (education_level='MIDDLE_SCHOOL'),
 granted_by text, granted_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz,
 PRIMARY KEY(organization_id,user_id,education_level),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.users(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,granted_by) REFERENCES public.users(organization_id,id)
);
ALTER TABLE public.user_education_level_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_education_level_access FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_education_level_access FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.user_education_level_access TO service_role;


CREATE SCHEMA education_private;
REVOKE ALL ON SCHEMA education_private FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE public.students ADD CONSTRAINT release_student_scope UNIQUE(organization_id,education_level,id);
ALTER TABLE public.teachers ADD CONSTRAINT release_teacher_scope UNIQUE(organization_id,education_level,id);
CREATE UNIQUE INDEX students_active_level_user_unique_idx ON public.students(organization_id,education_level,user_id) WHERE is_active;
CREATE UNIQUE INDEX teachers_active_level_user_unique_idx ON public.teachers(organization_id,education_level,user_id) WHERE is_active;

-- Staging only. Keep LGS imports intact. YKS has explicit, independent test sections.
CREATE TABLE education_private.yks_exam_results (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id text NOT NULL REFERENCES public.organizations(id),
 education_level public.education_level NOT NULL DEFAULT 'HIGH_SCHOOL' CHECK(education_level='HIGH_SCHOOL'),
 student_id text NOT NULL,
 exam_type text NOT NULL CHECK(exam_type IN ('TYT','AYT','YDT')),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 120),
 exam_date date NOT NULL,
 scores jsonb NOT NULL CHECK(jsonb_typeof(scores)='array' AND jsonb_array_length(scores) BETWEEN 1 AND 4),
 created_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 request_key uuid NOT NULL,
 FOREIGN KEY(organization_id,education_level,student_id) REFERENCES public.students(organization_id,education_level,id),
 UNIQUE(organization_id,student_id,exam_type,exam_date,title),
 UNIQUE(organization_id,request_key,student_id)
);
CREATE INDEX yks_exam_student_date_idx ON education_private.yks_exam_results(organization_id,student_id,exam_date DESC,id);
CREATE TABLE education_private.yks_import_receipts (
 organization_id text NOT NULL REFERENCES public.organizations(id),
 request_key uuid NOT NULL,
 actor_id text NOT NULL REFERENCES public.users(id),
 payload_hash text NOT NULL,
 saved_count integer NOT NULL CHECK(saved_count BETWEEN 1 AND 100),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,request_key)
);
ALTER TABLE education_private.yks_exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE education_private.yks_import_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE education_private.yks_exam_results,education_private.yks_import_receipts FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION education_private.yks_section_limit(p_type text,p_section text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO ''
AS $$
 SELECT CASE
 WHEN p_type='TYT' AND p_section IN ('TURKISH','MATH') THEN 40
 WHEN p_type='TYT' AND p_section IN ('SOCIAL','SCIENCE') THEN 20
 WHEN p_type='AYT' AND p_section IN ('LITERATURE_SOCIAL1','SOCIAL2','MATH','SCIENCE') THEN 40
 WHEN p_type='YDT' AND p_section='LANGUAGE' THEN 80
 ELSE NULL END
$$;


REVOKE ALL ON FUNCTION education_private.yks_section_limit(text,text) FROM PUBLIC,anon,authenticated,service_role;

SET LOCAL statement_timeout='120s';
DO $after$
DECLARE item record; changed boolean; extras text[];
BEGIN
 FOR item IN SELECT * FROM pg_temp.release_scope LOOP
   extras:=CASE WHEN item.scoped THEN ARRAY['education_level'] ELSE ARRAY[]::text[] END;
   IF item.name='weekly_plans' THEN
     extras:=extras||ARRAY['start_date','end_date','created_by_teacher_id','title'];
   END IF;
   IF item.scoped THEN
     EXECUTE format('SELECT EXISTS(SELECT FROM public.%I WHERE education_level IS DISTINCT FROM ''MIDDLE_SCHOOL'')',item.name) INTO changed;
     IF changed THEN RAISE EXCEPTION 'LEVEL_CHANGED %',item.name; END IF;
   END IF;
   EXECUTE format('WITH old_rows AS (SELECT digest FROM pg_temp.release_baseline WHERE rel=$1),
      new_rows AS (SELECT sha256(convert_to((to_jsonb(v)-$2)::text,''UTF8'')) FROM public.%I v)
      SELECT EXISTS((TABLE old_rows EXCEPT ALL TABLE new_rows)
        UNION ALL (TABLE new_rows EXCEPT ALL TABLE old_rows))',item.name)
      INTO changed USING item.name,extras;
   IF changed THEN RAISE EXCEPTION 'RECORDS_CHANGED %',item.name; END IF;
 END LOOP;
 IF EXISTS (SELECT FROM public.user_education_level_access)
 OR EXISTS (SELECT FROM education_private.yks_exam_results)
 OR EXISTS (SELECT FROM education_private.yks_import_receipts)
 OR has_table_privilege('authenticated','public.auth_sessions','SELECT')
 OR has_table_privilege('anon','public.user_education_level_access','SELECT')
 THEN RAISE EXCEPTION 'REVIEW_NEW_ACCESS'; END IF;
END $after$;
SELECT s.name AS verified_table,count(b.digest) AS verified_rows
FROM pg_temp.release_scope s LEFT JOIN pg_temp.release_baseline b ON b.rel=s.name
GROUP BY s.name ORDER BY s.name;
NOTIFY pgrst, 'reload schema';
COMMIT;
