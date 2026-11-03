DO $migration$
DECLARE
  credential_table_oid oid;
  credential_table_kind "char";
  user_id_attnum smallint;
  user_id_not_null boolean;
  existing_index record;
  has_user_id_unique_index boolean;
BEGIN
  credential_table_oid := to_regclass('public.auth_credentials');
  IF credential_table_oid IS NULL THEN
    RAISE EXCEPTION 'public.auth_credentials must exist before enforcing credential uniqueness';
  END IF;

  SELECT relkind
  INTO credential_table_kind
  FROM pg_class
  WHERE oid = credential_table_oid;

  IF credential_table_kind IS DISTINCT FROM 'r'::"char" THEN
    RAISE EXCEPTION 'public.auth_credentials must be an ordinary table';
  END IF;

  SELECT attnum, attnotnull
  INTO user_id_attnum, user_id_not_null
  FROM pg_attribute
  WHERE attrelid = credential_table_oid
    AND attname = 'user_id'
    AND attnum > 0
    AND NOT attisdropped;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'public.auth_credentials.user_id must exist';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.auth_credentials
    WHERE user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'NULL auth_credentials.user_id values must be resolved before migration';
  END IF;

  IF user_id_not_null IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'public.auth_credentials.user_id must be NOT NULL before migration';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.auth_credentials
    GROUP BY user_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate auth_credentials.user_id values must be resolved before migration';
  END IF;

  SELECT
    index_relation.relkind,
    index_metadata.indrelid,
    index_metadata.indisunique,
    index_metadata.indisvalid,
    index_metadata.indisready,
    index_metadata.indislive,
    index_metadata.indnkeyatts,
    index_metadata.indnatts,
    index_metadata.indpred IS NULL AS has_no_predicate,
    index_metadata.indexprs IS NULL AS has_no_expressions,
    access_method.amname,
    indexed_column.attname
  INTO existing_index
  FROM pg_class AS index_relation
  JOIN pg_namespace AS index_schema
    ON index_schema.oid = index_relation.relnamespace
  LEFT JOIN pg_index AS index_metadata
    ON index_metadata.indexrelid = index_relation.oid
  LEFT JOIN pg_am AS access_method
    ON access_method.oid = index_relation.relam
  LEFT JOIN pg_attribute AS indexed_column
    ON indexed_column.attrelid = index_metadata.indrelid
    AND indexed_column.attnum = index_metadata.indkey[0]
  WHERE index_schema.nspname = 'public'
    AND index_relation.relname = 'auth_credentials_user_id_key';

  IF FOUND THEN
    IF existing_index.relkind IS DISTINCT FROM 'i'::"char"
      OR existing_index.indrelid IS DISTINCT FROM credential_table_oid
      OR existing_index.indisunique IS DISTINCT FROM TRUE
      OR existing_index.indisvalid IS DISTINCT FROM TRUE
      OR existing_index.indisready IS DISTINCT FROM TRUE
      OR existing_index.indislive IS DISTINCT FROM TRUE
      OR existing_index.indnkeyatts IS DISTINCT FROM 1
      OR existing_index.indnatts IS DISTINCT FROM 1
      OR existing_index.has_no_predicate IS DISTINCT FROM TRUE
      OR existing_index.has_no_expressions IS DISTINCT FROM TRUE
      OR existing_index.amname IS DISTINCT FROM 'btree'
      OR existing_index.attname IS DISTINCT FROM 'user_id'
    THEN
      RAISE EXCEPTION 'public.auth_credentials_user_id_key exists but is not the expected unique index on public.auth_credentials(user_id)';
    END IF;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM pg_index AS index_metadata
    JOIN pg_class AS index_relation
      ON index_relation.oid = index_metadata.indexrelid
    JOIN pg_am AS access_method
      ON access_method.oid = index_relation.relam
    WHERE index_metadata.indrelid = credential_table_oid
      AND index_metadata.indisunique
      AND index_metadata.indisvalid
      AND index_metadata.indisready
      AND index_metadata.indislive
      AND index_metadata.indnkeyatts = 1
      AND index_metadata.indnatts = 1
      AND index_metadata.indkey[0] = user_id_attnum
      AND index_metadata.indpred IS NULL
      AND index_metadata.indexprs IS NULL
      AND access_method.amname = 'btree'
  )
  INTO has_user_id_unique_index;

  IF NOT has_user_id_unique_index THEN
    EXECUTE 'CREATE UNIQUE INDEX auth_credentials_user_id_key ON public.auth_credentials (user_id)';
  END IF;
END;
$migration$;
