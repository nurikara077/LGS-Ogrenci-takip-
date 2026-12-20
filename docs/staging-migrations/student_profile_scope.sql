-- Staging only. Keep existing class checks, grants and function attributes.
-- Without an explicit level, the original single-profile rule still applies.
DO $migration$
DECLARE
 target regprocedure := 'education_private.student_portal_identity(text,text,public.education_level)'::regprocedure;
 definition text := pg_get_functiondef(target);
BEGIN
 IF (SELECT md5(regexp_replace(prosrc,'[[:space:]]','','g')) FROM pg_proc WHERE oid=target)
    <> 'a4650656b522269f2346814bba948e18'
 OR strpos(definition,'x.is_active)<>1')=0 OR strpos(definition,'g.revoked_at IS NULL)<>1')=0 THEN
   RAISE EXCEPTION 'Unexpected student identity version';
 END IF;
 definition := replace(definition,'x.is_active)<>1','x.is_active AND (l IS NULL OR x.education_level=l))<>1');
 definition := replace(definition,'g.revoked_at IS NULL)<>1','g.revoked_at IS NULL AND (l IS NULL OR g.education_level=l))<>1');
 EXECUTE definition;
END $migration$;
