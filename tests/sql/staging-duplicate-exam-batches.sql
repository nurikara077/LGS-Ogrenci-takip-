-- Staging only. Synthetic organization, rolled back even when assertions pass.
BEGIN;
SET LOCAL statement_timeout = '25s';
DO $test$
DECLARE
  o text := 'test043-'||gen_random_uuid();
  a text := o||'-admin';
  u text := o||'-user';
  s text := o||'-student';
  imp uuid;
  i int;
  kind text;
  payload jsonb;
  scores jsonb;
  res jsonb;
  idx text;
BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic 043',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role)
    VALUES(a,o,a||'@example.invalid','Admin','ADMIN'),(u,o,u||'@example.invalid','Test','STUDENT');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level)
    VALUES(o,a,'HIGH_SCHOOL'),(o,a,'MIDDLE_SCHOOL'),(o,u,'HIGH_SCHOOL') ON CONFLICT DO NOTHING;
  INSERT INTO public.students(id,organization_id,user_id,education_level) VALUES(s,o,u,'HIGH_SCHOOL');

  -- Different file hashes and names, identical student results on attempts 1 and 2.
  FOR i IN 1..3 LOOP
    imp:=gen_random_uuid();
    BEGIN
      INSERT INTO public.exam_result_imports(id,organization_id,education_level,title,exam_date,pdf_path,pdf_sha256,created_by)
        VALUES(imp,o,'MIDDLE_SCHOOL','Test '||i,current_date,imp::text||'.pdf',repeat(i::text,64),a);
      INSERT INTO public.exam_result_import_rows(import_id,organization_id,education_level,row_number,title,exam_date,student_label,student_number,subject_scores,status)
        VALUES(imp,o,'MIDDLE_SCHOOL',1,'Test '||i,current_date,'Example','001',
          jsonb_build_array(jsonb_build_object('subject_id','MAT','correct',CASE WHEN i=3 THEN 8 ELSE 7 END,'incorrect',1,'question_count',20)),'NEEDS_REVIEW');
      SET CONSTRAINTS common_exam_seal IMMEDIATE;
      SET CONSTRAINTS common_exam_seal DEFERRED;
      IF i=2 THEN RAISE EXCEPTION 'Duplicate common batch accepted'; END IF;
      -- Simulate a legacy unsealed batch only on the first synthetic record.
      IF i=1 THEN UPDATE public.exam_result_imports SET content_fingerprint=NULL WHERE id=imp AND organization_id=o; END IF;
    EXCEPTION WHEN unique_violation THEN
      IF i<>2 OR SQLERRM<>'Duplicate historical exam import' THEN RAISE; END IF;
    END;
  END LOOP;
  IF (SELECT count(*) FROM public.exam_result_imports WHERE organization_id=o)<>2 THEN RAISE EXCEPTION 'Invalid common batch count'; END IF;

  FOREACH kind IN ARRAY ARRAY['TYT','AYT','YDT'] LOOP
    SELECT jsonb_agg(jsonb_build_object('section',sec,'correct',10,'incorrect',2) ORDER BY sec) INTO scores
      FROM unnest(CASE kind WHEN 'TYT' THEN ARRAY['TURKISH','SOCIAL','MATH','SCIENCE']
        WHEN 'AYT' THEN ARRAY['SCIENCE','MATH'] ELSE ARRAY['LANGUAGE'] END) sec;
    payload:=jsonb_build_object('requestId',gen_random_uuid(),'examType',kind,'title','Test','examDate',current_date,
      'rows',jsonb_build_array(jsonb_build_object('studentId',s,'expectedName','Test','expectedNumber',NULL,'scores',scores)));
    res:=public.education_admin_yks_create(o,a,payload);
    IF res->>'createdCount' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Missing batch'; END IF;
    res:=public.education_admin_yks_create(o,a,payload);
    IF res->>'replayed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Not replayed'; END IF;
    payload:=payload||jsonb_build_object('requestId',gen_random_uuid(),'title','Renamed');
    BEGIN
      PERFORM public.education_admin_yks_create(o,a,payload);
      RAISE EXCEPTION 'Renamed YKS batch accepted';
    EXCEPTION WHEN unique_violation THEN
      GET STACKED DIAGNOSTICS idx=CONSTRAINT_NAME;
      IF idx IS DISTINCT FROM 'yks_batch_once' THEN RAISE; END IF;
    END;
    PERFORM public.education_admin_yks_create(o,a,payload||jsonb_build_object('examDate',current_date-1));
  END LOOP;
  IF (SELECT count(*) FROM education_private.yks_exam_results WHERE organization_id=o)<>6
    OR (SELECT count(*) FROM education_private.yks_import_receipts WHERE organization_id=o)<>6
    THEN RAISE EXCEPTION 'YKS partial writes'; END IF;
END
$test$;
SELECT '043 PASS' AS result;
ROLLBACK;
