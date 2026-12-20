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
