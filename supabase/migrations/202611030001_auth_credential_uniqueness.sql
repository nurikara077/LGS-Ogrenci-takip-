DO $$
BEGIN
  IF to_regclass('public.auth_credentials') IS NULL THEN
    RAISE EXCEPTION 'public.auth_credentials must exist before enforcing credential uniqueness';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.auth_credentials
    GROUP BY user_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate auth_credentials.user_id values must be resolved before migration';
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS auth_credentials_user_id_key
  ON public.auth_credentials (user_id);
