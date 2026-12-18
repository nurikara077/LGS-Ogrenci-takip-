-- STAGING migration. Requires the education_level foundation, row security,
-- account-access management and assessments migrations from 11–12 Dec 2026.
-- Deliberately not in the automatically executed migration directory yet.
-- Teacher rights are derived atomically at read time; legacy access rows
-- remain intact for audit, but are not an authorization source for teachers.
-- Admin and student access continues using the existing access table.

CREATE OR REPLACE FUNCTION education_private.teacher_assignment_levels(p_org text, p_user text)
RETURNS public.education_level[]
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT ARRAY(
    SELECT DISTINCT t.education_level
    FROM public.teachers t
    JOIN public.users u ON u.organization_id=t.organization_id AND u.id=t.user_id
      AND u.role='TEACHER' AND u.is_active
    WHERE t.organization_id=p_org AND t.user_id=p_user AND t.is_active
      AND (
        EXISTS (
          SELECT 1
          FROM public.teacher_class_relations r
          JOIN public.classes c ON c.organization_id=r.organization_id
            AND c.id=r.class_id AND c.education_level=r.education_level AND c.is_active
          JOIN public.subjects s ON s.organization_id=r.organization_id
            AND s.id=r.subject_id AND s.education_level=r.education_level AND s.is_active
          WHERE r.organization_id=t.organization_id AND r.teacher_id=t.id
            AND r.education_level=t.education_level AND r.is_active
            AND ((c.education_level='MIDDLE_SCHOOL' AND c.grade_level BETWEEN 5 AND 8)
              OR (c.education_level='HIGH_SCHOOL' AND c.grade_level BETWEEN 9 AND 12))
        )
        OR EXISTS (
          SELECT 1
          FROM public.teacher_student_relations r
          JOIN public.students s ON s.organization_id=r.organization_id
            AND s.id=r.student_id AND s.education_level=r.education_level AND s.is_active
          JOIN public.users su ON su.organization_id=s.organization_id AND su.id=s.user_id
            AND su.role='STUDENT' AND su.is_active
          WHERE r.organization_id=t.organization_id AND r.teacher_id=t.id
            AND r.education_level=t.education_level AND r.is_active
            AND r.relation_type IN ('PRIVATE_TUTOR','INSTITUTIONAL')
            AND (s.class_id IS NULL OR EXISTS (
              SELECT 1 FROM public.classes c WHERE c.organization_id=s.organization_id
                AND c.id=s.class_id AND c.education_level=s.education_level AND c.is_active
                AND ((c.education_level='MIDDLE_SCHOOL' AND c.grade_level BETWEEN 5 AND 8)
                  OR (c.education_level='HIGH_SCHOOL' AND c.grade_level BETWEEN 9 AND 12))
            ))
        )
      )
    ORDER BY t.education_level
  )
$function$;

-- Private helper; only trusted definer functions (postgres) need execution.
REVOKE ALL ON FUNCTION education_private.teacher_assignment_levels(text,text) FROM PUBLIC, anon, authenticated, service_role, lgs_education_runtime;

-- Keep the previous security boundary and ACL, but replace the teacher grant
-- predicate with the live, assignment-derived predicate.
CREATE OR REPLACE FUNCTION education_private.has_education_access()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH scope AS (
    SELECT education_private.request_claim('lgs_organization_id') AS org_id,
      education_private.request_claim('lgs_user_id') AS user_id,
      CASE education_private.request_claim('lgs_education_level')
        WHEN 'MIDDLE_SCHOOL' THEN 'MIDDLE_SCHOOL'::public.education_level
        WHEN 'HIGH_SCHOOL' THEN 'HIGH_SCHOOL'::public.education_level
      END AS level
  )
  SELECT EXISTS (
    SELECT 1 FROM scope sc
    JOIN public.users account ON account.organization_id=sc.org_id AND account.id=sc.user_id
    WHERE sc.level IS NOT NULL AND account.is_active
      AND CASE WHEN account.role='TEACHER'
        THEN sc.level=ANY(education_private.teacher_assignment_levels(sc.org_id,sc.user_id))
        WHEN account.role IN ('ADMIN','INSTITUTE_ADMIN','STUDENT')
        THEN EXISTS (
          SELECT 1 FROM public.user_education_level_access access
          WHERE access.organization_id=sc.org_id AND access.user_id=sc.user_id
            AND access.education_level=sc.level AND access.revoked_at IS NULL
        )
        ELSE false END
  )
$function$;

-- Despite the historical name, this is called exclusively by the scoped
-- administrator homework workspace and class-setup operation. An active
-- teacher must be selectable *before* their first class assignment, otherwise
-- requiring an existing level grant would make automatic access circular.
CREATE OR REPLACE FUNCTION education_private.assessment_teacher_has_level(teacher_user_id text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT education_private.is_education_admin() AND EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.organization_id=education_private.request_claim('lgs_organization_id')
      AND u.id=teacher_user_id AND u.role='TEACHER' AND u.is_active
  )
$function$;

-- New teacher accounts are not implicitly assigned middle school. Preserve
-- the legacy administrator/student grant behavior.
CREATE OR REPLACE FUNCTION education_private.grant_legacy_middle_school_access()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.is_active AND NEW.role IS DISTINCT FROM 'TEACHER' THEN
    INSERT INTO public.user_education_level_access (organization_id, user_id, education_level)
    VALUES (NEW.organization_id, NEW.id, 'MIDDLE_SCHOOL')
    ON CONFLICT (organization_id, user_id, education_level) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

-- When an account changes from a teacher to a different role, stop any old
-- teacher grant from becoming a manual non-teacher grant. This does not
-- remove audit history and does not affect existing admin/student accounts.
CREATE OR REPLACE FUNCTION education_private.clear_legacy_teacher_grants_on_role_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF OLD.role='TEACHER' AND NEW.role IS DISTINCT FROM OLD.role THEN
    UPDATE public.user_education_level_access
    SET revoked_at=clock_timestamp()
    WHERE organization_id=OLD.organization_id AND user_id=OLD.id AND revoked_at IS NULL;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION education_private.clear_legacy_teacher_grants_on_role_change() FROM PUBLIC, anon, authenticated, service_role, lgs_education_runtime;
CREATE TRIGGER users_clear_legacy_teacher_grants_on_role_change
AFTER UPDATE OF role ON public.users FOR EACH ROW
WHEN (OLD.role IS DISTINCT FROM NEW.role)
EXECUTE FUNCTION education_private.clear_legacy_teacher_grants_on_role_change();

-- Only the authenticated server can invoke the metadata RPC. No names, class
-- IDs or student IDs are returned; the result is a single consistent statement.
CREATE OR REPLACE FUNCTION education_private.teacher_school_access_metadata(p_org text,p_actor text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  levels public.education_level[];
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.users u WHERE u.organization_id=p_org AND u.id=p_actor AND u.role='TEACHER' AND u.is_active
  ) THEN
    RAISE EXCEPTION 'Active teacher account required' USING ERRCODE='42501';
  END IF;
  levels := education_private.teacher_assignment_levels(p_org,p_actor);
  RETURN jsonb_build_object(
    'assignedLevels',levels,
    'grantedLevels',levels,
    'allowedLevels',levels,
    'defaultLevel',CASE WHEN 'MIDDLE_SCHOOL'::public.education_level=ANY(levels) THEN 'MIDDLE_SCHOOL'::public.education_level
      WHEN 'HIGH_SCHOOL'::public.education_level=ANY(levels) THEN 'HIGH_SCHOOL'::public.education_level ELSE NULL END,
    'status',CASE WHEN cardinality(levels)>0 THEN 'READY' ELSE 'NO_ASSIGNMENTS' END
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.education_teacher_school_access(p_org text,p_actor text)
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY INVOKER
SET search_path TO ''
AS $function$ SELECT education_private.teacher_school_access_metadata(p_org,p_actor) $function$;

REVOKE ALL ON FUNCTION education_private.teacher_school_access_metadata(text,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_school_access_metadata(text,text) TO service_role;
REVOKE ALL ON FUNCTION public.education_teacher_school_access(text,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION public.education_teacher_school_access(text,text) TO service_role;

-- Preserve the admin account listing and audit behavior, using derived teacher rights.
CREATE OR REPLACE FUNCTION education_private.list_access_accounts(p_org text, p_actor text, p_search text, p_after text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT education_private.can_manage_account_access(p_org, p_actor) THEN
    RAISE EXCEPTION 'Account access administrator required' USING ERRCODE = '42501';
  END IF;
  RETURN (
    WITH accounts AS (
      SELECT u.id, u.display_name, u.email, u.role
      FROM public.users u
      WHERE u.organization_id = p_org AND u.is_active
        AND (p_after IS NULL OR u.id > p_after)
        AND (
          coalesce(p_search, '') = ''
          OR strpos(lower(u.display_name), lower(p_search)) > 0
          OR strpos(lower(u.email), lower(p_search)) > 0
        )
      ORDER BY u.id
      LIMIT 51
    ), page AS (
      SELECT * FROM accounts ORDER BY id LIMIT 50
    )
    SELECT jsonb_build_object(
      'accounts', coalesce(jsonb_agg(
        jsonb_build_object(
          'id', u.id, 'displayName', u.display_name, 'email', u.email, 'role', u.role,
          'levels', CASE WHEN u.role='TEACHER' THEN education_private.teacher_assignment_levels(p_org,u.id) ELSE ARRAY(
            SELECT access.education_level FROM public.user_education_level_access access
            WHERE access.organization_id = p_org AND access.user_id = u.id AND access.revoked_at IS NULL
            ORDER BY access.education_level
          ) END
        ) ORDER BY u.id
      ), '[]'::jsonb),
      'nextCursor', CASE WHEN (SELECT count(*) FROM accounts) > 50 THEN max(u.id) ELSE NULL END
    )
    FROM page u
  );
END;
$function$;

-- Teachers are not manually granted/revoked: edit the actual assignment instead.
CREATE OR REPLACE FUNCTION education_private.set_account_access(p_org text, p_actor text, p_target text, p_levels public.education_level[], p_expected public.education_level[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  previous_levels public.education_level[];
  desired_levels public.education_level[];
  expected_levels public.education_level[];
  changed_at timestamptz;
BEGIN
  -- Serialize edits to each account and take the locks in stable order.
  PERFORM 1 FROM public.users
  WHERE organization_id = p_org AND id IN (p_actor, p_target)
  ORDER BY id FOR UPDATE;

  IF NOT education_private.can_manage_account_access(p_org, p_actor) THEN
    RAISE EXCEPTION 'Account access administrator required' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.users WHERE organization_id = p_org AND id = p_target AND is_active
  ) THEN
    RAISE EXCEPTION 'Active account not found' USING ERRCODE = 'P0002';
  END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE organization_id=p_org AND id=p_target AND role='TEACHER') THEN
    RAISE EXCEPTION 'Teacher education access is derived from active assignments' USING ERRCODE='42501';
  END IF;
  IF p_levels IS NULL OR p_expected IS NULL
    OR array_position(p_levels, NULL) IS NOT NULL OR array_position(p_expected, NULL) IS NOT NULL
    OR cardinality(p_levels) > 2 OR cardinality(p_expected) > 2
  THEN
    RAISE EXCEPTION 'Invalid education levels' USING ERRCODE = '22023';
  END IF;
  desired_levels := ARRAY(SELECT DISTINCT v FROM unnest(p_levels) AS level(v) ORDER BY v);
  expected_levels := ARRAY(SELECT DISTINCT v FROM unnest(p_expected) AS level(v) ORDER BY v);
  IF p_actor = p_target AND cardinality(desired_levels) = 0 THEN
    RAISE EXCEPTION 'Keep one level on your administrator account' USING ERRCODE = '22023';
  END IF;
  previous_levels := ARRAY(
    SELECT education_level FROM public.user_education_level_access
    WHERE organization_id = p_org AND user_id = p_target AND revoked_at IS NULL
    ORDER BY education_level
  );
  IF previous_levels = desired_levels THEN
    RETURN jsonb_build_object('id', p_target, 'levels', desired_levels);
  END IF;
  IF previous_levels <> expected_levels THEN
    RAISE EXCEPTION 'Education levels were modified' USING ERRCODE = '40001';
  END IF;

  changed_at := clock_timestamp();
  UPDATE public.user_education_level_access
  SET revoked_at = changed_at
  WHERE organization_id = p_org AND user_id = p_target
    AND revoked_at IS NULL AND NOT (education_level = ANY(desired_levels));

  INSERT INTO public.user_education_level_access AS access (
    organization_id, user_id, education_level, granted_by, granted_at
  )
  SELECT p_org, p_target, level, p_actor, changed_at FROM unnest(desired_levels) AS level
  ON CONFLICT (organization_id, user_id, education_level) DO UPDATE
    SET revoked_at = NULL, granted_by = EXCLUDED.granted_by, granted_at = EXCLUDED.granted_at
    WHERE access.revoked_at IS NOT NULL;

  INSERT INTO education_private.account_access_audit (
    organization_id, actor_user_id, target_user_id, previous_levels, new_levels, recorded_at
  )
  VALUES (p_org, p_actor, p_target, previous_levels, desired_levels, changed_at);
  RETURN jsonb_build_object('id', p_target, 'levels', desired_levels);
END;
$function$;
