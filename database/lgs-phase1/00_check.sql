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
