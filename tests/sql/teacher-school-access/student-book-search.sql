BEGIN;
DO $test$
DECLARE o text:='edu-lifecycle-'||gen_random_uuid(); a text:=o||'-admin'; lim text:=o||'-limited'; u text:=o||'-student'; t text:=o||'-teacher'; l public.education_level:='MIDDLE_SCHOOL'; h public.education_level:='HIGH_SCHOOL';
 sm text:=o||'-mid'; sh text:=o||'-high'; cm text:=o||'-class-m'; ch text:=o||'-class-h'; tm text:=o||'-teacher-m'; subm text:=o||'-sub-m'; subh text:=o||'-sub-h'; book text:=o||'-book';
  j jsonb; version text;
BEGIN
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic Lifecycle',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Admin','ADMIN'),(lim,o,lim||'@example.invalid','Limited','ADMIN'),(u,o,u||'@example.invalid','Pupil','STUDENT'),(t,o,t||'@example.invalid','Teacher','TEACHER');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,a,l),(o,a,h),(o,lim,l),(o,u,l) ON CONFLICT DO NOTHING;
  INSERT INTO public.subjects(id,organization_id,education_level,name,code) VALUES(subm,o,l,'Math','MAT'),(subh,o,h,'Math','MAT');
  INSERT INTO public.classes(id,organization_id,education_level,name,grade_level,academic_year) VALUES(cm,o,l,'8-A',8,'2026-2027'),(ch,o,h,'9-A',9,'2026-2027');
  INSERT INTO public.students(id,organization_id,education_level,user_id,class_id,student_number) VALUES(sm,o,l,u,cm,'12');
  INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page) VALUES(book,o,l,8,subm,'Book',100,1,100);
  INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by) VALUES(o||'-cr',o,l,cm,book,a);
-- Run within the isolated admin-lifecycle fixture, before SET LOCAL ROLE.
  INSERT INTO public.subjects(id,organization_id,education_level,name,code) VALUES(o||'-s2',o,l,'Fen','FEN');
  INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,publisher,total_pages,start_page,end_page)
    SELECT o||'-b'||i,o,l,8,CASE WHEN i=301 THEN o||'-s2' ELSE subm END,
      CASE WHEN i=301 THEN 'Zirve ÇÖZÜM' WHEN i=302 THEN 'Private' ELSE 'ABC '||i END,
      CASE WHEN i=301 THEN 'IŞIK İLETİŞİM' ELSE NULL END,100,1,100
    FROM generate_series(1,302) i;
  INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by)
    SELECT o||'-link'||i,o,l,cm,o||'-b'||i,a FROM generate_series(1,301) i;
  SET LOCAL ROLE service_role;
  j:=public.education_student_book_search(o,u,l,'',NULL,0);
  IF (j->>'total')::int<>302 OR jsonb_array_length(j->'resources')<>24 OR jsonb_array_length(j->'subjects')<>2 THEN RAISE EXCEPTION 'page or subjects'; END IF;
  j:=public.education_student_book_search(o,u,l,'',NULL,12);
  IF jsonb_array_length(j->'resources')<>14 THEN RAISE EXCEPTION 'last page'; END IF;
  FOREACH version IN ARRAY ARRAY['  çözüm ','ışık','İLETİŞİM','iletişim','zirve'] LOOP
    j:=public.education_student_book_search(o,u,l,version,o||'-s2',0);
    IF j->>'total' IS DISTINCT FROM '1' OR j#>>'{resources,0,id}' IS DISTINCT FROM o||'-b301' THEN RAISE EXCEPTION 'search %',version; END IF;
  END LOOP;
  IF public.education_student_book_search(o,u,l,'ışık',subm,0)->>'total'<>'0'
    OR public.education_student_book_search(o,u,l,'Private',null,0)->>'total'<>'0'
    OR public.education_student_book_search(o,u,l,'%',null,0)->>'total'<>'0'
    OR public.education_student_book_search(o,u,l,'',subm,0)->>'total'<>'301' THEN RAISE EXCEPTION 'filters'; END IF;
  BEGIN
    PERFORM public.education_student_book_search(o,t,l,'',null,0);
    RAISE EXCEPTION 'teacher allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.education_student_book_search(o,u,h,'',null,0);
    RAISE EXCEPTION 'level allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
END; END $test$;
ROLLBACK;
