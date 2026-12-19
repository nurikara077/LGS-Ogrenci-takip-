SET LOCAL lock_timeout='3s';
DO $$ BEGIN
 IF to_regprocedure('public.education_assessment_rpc(text,text,public.education_level,text,jsonb)') IS NULL OR to_regclass('public.user_education_level_access') IS NULL THEN RAISE EXCEPTION 'Requires staging education schema'; END IF;
END $$;
CREATE FUNCTION public.exam_result_content_fingerprint(p_rows jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
  WITH normalized_rows AS (
    SELECT
      coalesce(
        nullif(
          regexp_replace(
            lower(translate(btrim(row_data.value ->> 'student_number'), 'ÇĞİÖŞÜçğıöşü', 'CGIOSUcgiosu')),
            '[^a-z0-9]+',
            '',
            'g'
          ),
          ''
        ),
        nullif(
          regexp_replace(
            lower(translate(btrim(row_data.value ->> 'student_label'), 'ÇĞİÖŞÜçğıöşü', 'CGIOSUcgiosu')),
            '[^a-z0-9]+',
            '',
            'g'
          ),
          ''
        ),
        'row' || row_data.ordinality::text
      ) AS student_key,
      coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'subject', subject_data.subject_key,
            'correct', coalesce(subject_data.score ->> 'correct', ''),
            'incorrect', coalesce(subject_data.score ->> 'incorrect', ''),
            'question_count', coalesce(subject_data.score ->> 'question_count', '')
          )
          ORDER BY
            subject_data.subject_key,
            coalesce(subject_data.score ->> 'correct', ''),
            coalesce(subject_data.score ->> 'incorrect', ''),
            coalesce(subject_data.score ->> 'question_count', '')
        )
        FROM (
          SELECT
            score,
            coalesce(
              nullif(
                regexp_replace(
                  lower(translate(btrim(score ->> 'subject_id'), 'ÇĞİÖŞÜçğıöşü', 'CGIOSUcgiosu')),
                  '[^a-z0-9]+',
                  '',
                  'g'
                ),
                ''
              ),
              nullif(
                regexp_replace(
                  lower(translate(btrim(score ->> 'subject_name'), 'ÇĞİÖŞÜçğıöşü', 'CGIOSUcgiosu')),
                  '[^a-z0-9]+',
                  '',
                  'g'
                ),
                ''
              ),
              'unknown'
            ) AS subject_key
          FROM jsonb_array_elements(
            CASE
              WHEN jsonb_typeof(row_data.value -> 'subject_scores') = 'array'
                THEN row_data.value -> 'subject_scores'
              ELSE '[]'::jsonb
            END
          ) AS score
        ) AS subject_data
      ), '[]'::jsonb) AS subjects
    FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS row_data(value, ordinality)
  )
  SELECT encode(
    extensions.digest(
      coalesce(
        jsonb_agg(
          jsonb_build_object('student', student_key, 'subjects', subjects)
          ORDER BY student_key, subjects::text
        ),
        '[]'::jsonb
      )::text,
      'sha256'
    ),
    'hex'
  )
  FROM normalized_rows;
$function$
;
REVOKE ALL ON FUNCTION public.exam_result_content_fingerprint(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.exam_result_content_fingerprint(jsonb) TO service_role;
ALTER TABLE public.exam_result_imports ADD COLUMN content_fingerprint text;
CREATE UNIQUE INDEX common_exam_content ON public.exam_result_imports(organization_id,education_level,content_fingerprint) WHERE content_fingerprint IS NOT NULL;
CREATE FUNCTION education_private.seal_new_exam_import() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE h text;
BEGIN
 IF TG_RELID <> 'public.exam_result_imports'::regclass OR TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'INVALID_TARGET'; END IF;
 SELECT public.exam_result_content_fingerprint(jsonb_agg(jsonb_build_object(
 'student_number',r.student_number,'student_label',r.student_label,'subject_scores',r.subject_scores) ORDER BY r.row_number))
 INTO h FROM public.exam_result_import_rows r WHERE r.import_id=NEW.id AND r.organization_id=NEW.organization_id AND r.education_level=NEW.education_level;
 IF h IS NULL THEN RAISE EXCEPTION 'IMPORT_WITHOUT_ROWS'; END IF;
 UPDATE public.exam_result_imports SET content_fingerprint=h WHERE id=NEW.id AND organization_id=NEW.organization_id AND education_level=NEW.education_level;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION education_private.seal_new_exam_import() FROM PUBLIC,anon,authenticated,service_role;
CREATE CONSTRAINT TRIGGER common_exam_seal AFTER INSERT ON public.exam_result_imports
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION education_private.seal_new_exam_import();
