-- Staging only. Keep the existing identity checks and task row lock.
DO $migration$
DECLARE
 snapshot regprocedure := 'education_private.student_portal_snapshot(text,text,public.education_level)'::regprocedure;
 writer regprocedure := 'education_private.student_portal_write(text,text,public.education_level,jsonb)'::regprocedure;
 view_sql text := pg_get_functiondef(snapshot);
 write_sql text := pg_get_functiondef(writer);
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=snapshot)<>'ff838b8cca76564ca158684668474a1e'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=writer)<>'f3db612f87077ac4e6e64d8c8d1560d0'
 OR strpos(view_sql,'''canSubmit'',t.verification_status')=0
 OR strpos(write_sql,'IF op<>''TEST'' THEN')=0 THEN
   RAISE EXCEPTION 'Review changed portal functions';
 END IF;
 EXECUTE replace(view_sql,'''canSubmit'',t.verification_status',$fragment$
 'remainingPages', CASE WHEN l='HIGH_SCHOOL' AND t.task_type='PAGE_TARGET'
   AND t.start_page>0 AND t.end_page>=t.start_page AND t.verification_status IS DISTINCT FROM 'REJECTED'
 THEN (SELECT coalesce(jsonb_agg(jsonb_build_array(lower(gap),upper(gap)-1) ORDER BY lower(gap)),'[]'::jsonb)
       FROM unnest(int8multirange(int8range(t.start_page::bigint,t.end_page::bigint+1)) -
         coalesce((SELECT range_agg(int8range(sr.start_page::bigint,sr.end_page::bigint+1))
           FROM public.study_records sr
           WHERE sr.organization_id=o AND sr.education_level=l AND sr.student_id=s.id
             AND sr.task_id=t.id AND NOT sr.is_deleted AND sr.start_page>0 AND sr.end_page>=sr.start_page),
           '{}'::int8multirange)) AS gaps(gap)) END,
 'canSubmit',t.verification_status$fragment$);
 EXECUTE replace(write_sql,'IF op<>''TEST'' THEN',$fragment$
 IF l='HIGH_SCHOOL' AND op='TASK' AND t.task_type='PAGE_TARGET'
 AND t.verification_status IS DISTINCT FROM 'REJECTED' AND EXISTS (
   SELECT FROM public.study_records sr WHERE sr.organization_id=o AND sr.education_level=l
   AND sr.student_id=s.id AND sr.task_id=t.id AND NOT sr.is_deleted
   AND sr.start_page<=hi AND sr.end_page>=lo
 ) THEN RAISE EXCEPTION 'PAGE_OVERLAP' USING ERRCODE='PT409'; END IF;
 IF op<>'TEST' THEN$fragment$);
END $migration$;
