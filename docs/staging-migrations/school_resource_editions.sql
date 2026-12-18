CREATE TABLE IF NOT EXISTS education_private.resource_editions(
 org text NOT NULL,level public.education_level NOT NULL,book_id text NOT NULL,previous_id text NOT NULL,
 PRIMARY KEY(org,level,book_id),CHECK(book_id<>previous_id));
CREATE INDEX IF NOT EXISTS edition_previous_idx ON education_private.resource_editions(org,level,previous_id);
REVOKE ALL ON education_private.resource_editions FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION education_private.admin_school_resource_mutate(o text, a text, l education_level, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE k uuid:=(p->>'requestId')::uuid;op text:=p->>'operation';h text:=encode(sha256(convert_to(p::text,'UTF8')),'hex');
 receipt education_private.admin_school_write_receipts; b public.resources; topic public.resource_topics; oldtest public.resource_tests; oldunit public.resource_units; desired boolean; before_value jsonb; after_value jsonb;
 entity text; book text:=p->>'resourceId'; name_value text:=btrim(p->>'name'); publisher_value text:=nullif(btrim(p->>'publisher'),'');
 subj text:=p->>'subjectId'; g integer; total integer; lo integer:=(p->>'startPage')::integer; hi integer:=(p->>'endPage')::integer;
 unit uuid; code_value text:=upper(btrim(p->>'code')); n integer; q integer; st text:=p->>'state'; evidence text:=nullif(btrim(p->>'evidence'),''); v_kind text:=p->>'kind'; target text:=p->>'targetId';
 result jsonb; changed boolean:=true;
BEGIN
 IF l IS NULL OR NOT(l=ANY(education_private.admin_school_levels(o,a))) THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 IF k IS NULL OR op IS NULL OR op NOT IN ('CREATE_RESOURCE','UPDATE_RESOURCE_LABEL','CREATE_RESOURCE_UNIT','CREATE_RESOURCE_TOPIC','SAVE_RESOURCE_TEST','ASSIGN_RESOURCE','REVOKE_RESOURCE','UPDATE_RESOURCE_UNIT','SET_RESOURCE_UNIT_ARCHIVED','UPDATE_RESOURCE_TOPIC','CORRECT_RESOURCE_TEST','SET_RESOURCE_TEST_ARCHIVED','SET_RESOURCE_ARCHIVED','UPDATE_RESOURCE_PAGES') THEN RAISE EXCEPTION 'Invalid operation' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':admin-school:'||k::text,0));
 SELECT * INTO receipt FROM education_private.admin_school_write_receipts WHERE organization_id=o AND request_id=k;
 IF FOUND THEN
  IF receipt.actor_id<>a OR receipt.education_level<>l OR receipt.payload_hash<>h THEN RAISE EXCEPTION 'Changed request' USING ERRCODE='PT409'; END IF;
  RETURN receipt.result||jsonb_build_object('replayed',true);
 END IF;
 IF op='CREATE_RESOURCE' THEN
  g:=(p->>'gradeLevel')::integer;total:=(p->>'totalPages')::integer;
  IF name_value IS NULL OR length(name_value) NOT BETWEEN 1 AND 160 OR length(publisher_value)>120 OR g IS NULL OR NOT((l='MIDDLE_SCHOOL' AND g BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND g BETWEEN 9 AND 12))
   OR total IS NULL OR total NOT BETWEEN 1 AND 10000 OR lo IS NULL OR hi IS NULL OR lo<1 OR hi<lo OR hi>total THEN RAISE EXCEPTION 'Invalid book' USING ERRCODE='22023'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.subjects WHERE organization_id=o AND education_level=l AND id=subj AND is_active) THEN RAISE EXCEPTION 'Subject outside scope' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(o||':school-resource-create:'||l::text,0));
  IF EXISTS(SELECT 1 FROM public.resources WHERE organization_id=o AND education_level=l AND grade_level=g AND subject_id=subj AND NOT is_deleted AND lower(btrim(name))=lower(name_value) AND lower(coalesce(publisher,''))=lower(coalesce(publisher_value,''))) THEN RAISE EXCEPTION 'Resource already exists' USING ERRCODE='PT409'; END IF;
  entity:='resource-school-'||k::text;book:=entity;
  IF p ? 'previousId' THEN
   SELECT * INTO b FROM public.resources WHERE organization_id=o AND education_level=l AND id=p->>'previousId' AND NOT is_deleted FOR SHARE;
   IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
   IF education_private.admin_resource_version(b) IS DISTINCT FROM p->>'previousVersion'
    OR b.grade_level<>g OR (b.subject_id IS NOT NULL AND b.subject_id<>subj) OR lower(btrim(b.name))=lower(name_value)
   THEN RAISE EXCEPTION 'Edition mismatch' USING ERRCODE='PT409'; END IF;
   INSERT INTO education_private.resource_editions VALUES(o,l,book,b.id);
   after_value:=jsonb_build_object('previousId',b.id);
  END IF;
  INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,publisher,total_pages,start_page,end_page) VALUES(entity,o,l,g,subj,name_value,publisher_value,total,lo,hi);
 ELSE
  SELECT * INTO b FROM public.resources WHERE organization_id=o AND education_level=l AND id=book AND NOT is_deleted FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Resource unavailable' USING ERRCODE='42501'; END IF;
  IF education_private.admin_resource_version(b) IS DISTINCT FROM p->>'expectedVersion' THEN RAISE EXCEPTION 'Resource changed' USING ERRCODE='PT409'; END IF;
  IF b.is_archived AND op NOT IN ('SET_RESOURCE_ARCHIVED','REVOKE_RESOURCE') THEN RAISE EXCEPTION 'Archived resource' USING ERRCODE='PT409'; END IF;
  IF op='SET_RESOURCE_ARCHIVED' THEN
   IF jsonb_typeof(p->'archived') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid archive state' USING ERRCODE='22023'; END IF;
   desired:=(p->>'archived')::boolean;entity:=b.id;changed:=b.is_archived IS DISTINCT FROM desired;
   IF changed THEN
    IF desired AND EXISTS(SELECT 1 FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.resource_id=b.id AND NOT t.is_deleted AND t.verification_status IS DISTINCT FROM 'VERIFIED') THEN RAISE EXCEPTION 'Unverified homework prevents archive' USING ERRCODE='PT409'; END IF;
    IF NOT desired AND (b.subject_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.subjects s WHERE s.organization_id=o AND s.education_level=l AND s.id=b.subject_id AND s.is_active)) THEN RAISE EXCEPTION 'Active subject required' USING ERRCODE='PT409'; END IF;
    before_value:=jsonb_build_object('archived',b.is_archived);after_value:=jsonb_build_object('archived',desired);
    UPDATE public.resources SET is_archived=desired,updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND id=b.id;
   END IF;
  ELSIF op='UPDATE_RESOURCE_PAGES' THEN
   total:=(p->>'totalPages')::integer;entity:=b.id;
   IF total IS NULL OR total NOT BETWEEN 1 AND 10000 OR lo IS NULL OR hi IS NULL OR lo<1 OR hi<lo OR hi>total THEN RAISE EXCEPTION 'Invalid book pages' USING ERRCODE='22023'; END IF;
   changed:=ROW(b.total_pages,b.start_page,b.end_page) IS DISTINCT FROM ROW(total,lo,hi);
   IF changed THEN
    IF EXISTS(SELECT 1 FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.resource_id=b.id)
     OR EXISTS(SELECT 1 FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=b.id)
     OR EXISTS(SELECT 1 FROM public.resource_topics r WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=b.id)
     OR EXISTS(SELECT 1 FROM public.class_resource_assignments r WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=b.id)
     OR EXISTS(SELECT 1 FROM public.student_resource_assignments r WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=b.id)
     OR EXISTS(SELECT 1 FROM public.teacher_resource_assignments r WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=b.id) THEN RAISE EXCEPTION 'Book pages used' USING ERRCODE='PT409'; END IF;
    before_value:=jsonb_build_object('totalPages',b.total_pages,'startPage',b.start_page,'endPage',b.end_page);
    after_value:=jsonb_build_object('totalPages',total,'startPage',lo,'endPage',hi);
    UPDATE public.resources SET total_pages=total,start_page=lo,end_page=hi,updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND id=b.id;
   END IF;
  ELSIF op='UPDATE_RESOURCE_UNIT' OR op='SET_RESOURCE_UNIT_ARCHIVED' THEN
   SELECT * INTO oldunit FROM public.resource_units WHERE organization_id=o AND education_level=l AND resource_id=b.id AND id=(p->>'unitId')::uuid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Unit outside scope' USING ERRCODE='42501'; END IF;
   entity:=oldunit.id::text;before_value:=jsonb_build_object('name',oldunit.name,'code',oldunit.code,'archived',oldunit.archived_at IS NOT NULL);
   IF op='UPDATE_RESOURCE_UNIT' THEN
    IF oldunit.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Unit archived' USING ERRCODE='PT409'; END IF;
    IF name_value IS NULL OR length(name_value) NOT BETWEEN 1 AND 120 OR code_value IS NULL OR code_value!~'^[A-Z0-9_-]{1,30}$' THEN RAISE EXCEPTION 'Invalid unit' USING ERRCODE='22023'; END IF;
    IF EXISTS(SELECT 1 FROM public.resource_units WHERE organization_id=o AND education_level=l AND resource_id=b.id AND id<>oldunit.id AND (upper(code)=code_value OR lower(btrim(name))=lower(name_value))) THEN RAISE EXCEPTION 'Unit already exists' USING ERRCODE='PT409'; END IF;
    changed:=ROW(oldunit.name,oldunit.code) IS DISTINCT FROM ROW(name_value,code_value);
    IF changed THEN UPDATE public.resource_units SET name=name_value,code=code_value WHERE organization_id=o AND education_level=l AND id=oldunit.id; END IF;
    after_value:=jsonb_build_object('name',name_value,'code',code_value,'archived',false);
   ELSE
    IF jsonb_typeof(p->'archived') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid archive state' USING ERRCODE='22023'; END IF;
    desired:=(p->>'archived')::boolean;changed:=(oldunit.archived_at IS NOT NULL) IS DISTINCT FROM desired;
    IF changed THEN
     IF desired AND EXISTS(SELECT 1 FROM public.resource_topics WHERE organization_id=o AND education_level=l AND resource_id=b.id AND resource_unit_id=oldunit.id) THEN RAISE EXCEPTION 'Unit contains topics' USING ERRCODE='PT409'; END IF;
     UPDATE public.resource_units SET archived_at=CASE WHEN desired THEN clock_timestamp() ELSE NULL END WHERE organization_id=o AND education_level=l AND id=oldunit.id;
    END IF;
    after_value:=jsonb_build_object('name',oldunit.name,'code',oldunit.code,'archived',desired);
   END IF;
  ELSIF op='UPDATE_RESOURCE_TOPIC' THEN
   SELECT * INTO topic FROM public.resource_topics WHERE organization_id=o AND education_level=l AND resource_id=b.id AND id=p->>'topicId' FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Topic outside scope' USING ERRCODE='42501'; END IF;
   unit:=(p->>'unitId')::uuid;entity:=topic.id;
   IF name_value IS NULL OR length(name_value) NOT BETWEEN 1 AND 160 OR lo IS NULL OR hi IS NULL OR b.start_page IS NULL OR b.end_page IS NULL OR lo<greatest(1,b.start_page) OR hi>b.end_page OR hi<lo THEN RAISE EXCEPTION 'Invalid topic pages' USING ERRCODE='22023'; END IF;
   IF unit IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.resource_units WHERE organization_id=o AND education_level=l AND resource_id=b.id AND id=unit AND archived_at IS NULL) THEN RAISE EXCEPTION 'Unit outside scope' USING ERRCODE='42501'; END IF;
   IF ROW(topic.resource_unit_id,topic.start_page,topic.end_page) IS DISTINCT FROM ROW(unit,lo,hi) AND
    (EXISTS(SELECT 1 FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.resource_topic_id=topic.id)
     OR EXISTS(SELECT 1 FROM public.resource_tests r WHERE r.organization_id=o AND r.education_level=l AND r.resource_topic_id=topic.id)) THEN RAISE EXCEPTION 'Topic structure used' USING ERRCODE='PT409'; END IF;
   IF EXISTS(SELECT 1 FROM public.resource_topics WHERE organization_id=o AND education_level=l AND resource_id=b.id AND id<>topic.id AND resource_unit_id IS NOT DISTINCT FROM unit AND lower(btrim(name))=lower(name_value) AND start_page=lo AND end_page=hi) THEN RAISE EXCEPTION 'Topic already exists' USING ERRCODE='PT409'; END IF;
   changed:=ROW(topic.name,topic.resource_unit_id,topic.start_page,topic.end_page) IS DISTINCT FROM ROW(name_value,unit,lo,hi);
   before_value:=jsonb_build_object('name',topic.name,'unitId',topic.resource_unit_id,'startPage',topic.start_page,'endPage',topic.end_page);
   after_value:=jsonb_build_object('name',name_value,'unitId',unit,'startPage',lo,'endPage',hi);
   IF changed THEN UPDATE public.resource_topics SET name=name_value,resource_unit_id=unit,start_page=lo,end_page=hi,updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND id=topic.id; END IF;
  ELSIF op='SET_RESOURCE_TEST_ARCHIVED' THEN
   SELECT * INTO oldtest FROM public.resource_tests WHERE organization_id=o AND education_level=l AND resource_id=b.id AND id=(p->>'testId')::uuid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Test outside scope' USING ERRCODE='42501'; END IF;
   IF oldtest.revision IS DISTINCT FROM (p->>'expectedRevision')::integer OR jsonb_typeof(p->'archived') IS DISTINCT FROM 'boolean' OR oldtest.state NOT IN ('PUBLISHED','ARCHIVED') THEN RAISE EXCEPTION 'Test changed' USING ERRCODE='PT409'; END IF;
   desired:=(p->>'archived')::boolean;entity:=oldtest.id::text;st:=CASE WHEN desired THEN 'ARCHIVED' ELSE 'PUBLISHED' END;changed:=oldtest.state<>st;
   IF changed THEN
    IF NOT desired AND (nullif(btrim(oldtest.evidence_ref),'') IS NULL OR NOT EXISTS(SELECT 1 FROM public.resource_topics q LEFT JOIN public.resource_units u ON u.organization_id=o AND u.education_level=l AND u.resource_id=b.id AND u.id=q.resource_unit_id WHERE q.organization_id=o AND q.education_level=l AND q.resource_id=b.id AND q.id=oldtest.resource_topic_id AND (q.resource_unit_id IS NULL OR (u.id IS NOT NULL AND u.archived_at IS NULL)) AND (oldtest.start_page IS NULL OR (oldtest.start_page>=greatest(1,b.start_page,q.start_page) AND oldtest.end_page<=least(b.end_page,q.end_page))))) THEN RAISE EXCEPTION 'Test evidence or range invalid' USING ERRCODE='PT409'; END IF;
    UPDATE public.resource_tests SET state=st,revision=revision+1 WHERE organization_id=o AND education_level=l AND id=oldtest.id;
   END IF;
   before_value:=jsonb_build_object('state',oldtest.state,'revision',oldtest.revision);after_value:=jsonb_build_object('state',st,'revision',oldtest.revision+CASE WHEN changed THEN 1 ELSE 0 END);
  ELSIF op='UPDATE_RESOURCE_LABEL' THEN
   IF name_value IS NULL OR length(name_value) NOT BETWEEN 1 AND 160 OR length(publisher_value)>120 THEN RAISE EXCEPTION 'Invalid label' USING ERRCODE='22023'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended(o||':school-resource-create:'||l::text,0));
   IF EXISTS(SELECT 1 FROM public.resources WHERE organization_id=o AND education_level=l AND id<>b.id AND grade_level=b.grade_level AND subject_id IS NOT DISTINCT FROM b.subject_id AND NOT is_deleted AND lower(btrim(name))=lower(name_value) AND lower(coalesce(publisher,''))=lower(coalesce(publisher_value,''))) THEN RAISE EXCEPTION 'Resource already exists' USING ERRCODE='PT409'; END IF;
   entity:=b.id;changed:=ROW(b.name,b.publisher) IS DISTINCT FROM ROW(name_value,publisher_value);
   IF changed THEN UPDATE public.resources SET name=name_value,publisher=publisher_value,updated_at=now() WHERE organization_id=o AND education_level=l AND id=b.id; END IF;
  ELSIF op='CREATE_RESOURCE_UNIT' THEN
   IF name_value IS NULL OR length(name_value) NOT BETWEEN 1 AND 120 OR code_value IS NULL OR code_value!~'^[A-Z0-9_-]{1,30}$' THEN RAISE EXCEPTION 'Invalid unit' USING ERRCODE='22023'; END IF;
   IF EXISTS(SELECT 1 FROM public.resource_units WHERE organization_id=o AND education_level=l AND resource_id=b.id AND (upper(code)=code_value OR lower(btrim(name))=lower(name_value))) THEN RAISE EXCEPTION 'Unit already exists' USING ERRCODE='PT409'; END IF;
   INSERT INTO public.resource_units(organization_id,education_level,resource_id,code,name,sort_order) VALUES(o,l,b.id,code_value,name_value,coalesce((SELECT max(sort_order)+1 FROM public.resource_units WHERE organization_id=o AND education_level=l AND resource_id=b.id),0)) RETURNING id::text INTO entity;
  ELSIF op='CREATE_RESOURCE_TOPIC' THEN
   IF name_value IS NULL OR length(name_value) NOT BETWEEN 1 AND 160 OR lo IS NULL OR hi IS NULL OR b.start_page IS NULL OR b.end_page IS NULL OR lo<greatest(1,b.start_page) OR hi>b.end_page OR hi<lo THEN RAISE EXCEPTION 'Invalid topic pages' USING ERRCODE='22023'; END IF;
   unit:=(p->>'unitId')::uuid;
   IF unit IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.resource_units WHERE organization_id=o AND education_level=l AND resource_id=b.id AND id=unit AND archived_at IS NULL) THEN RAISE EXCEPTION 'Unit outside scope' USING ERRCODE='42501'; END IF;
   IF EXISTS(SELECT 1 FROM public.resource_topics WHERE organization_id=o AND education_level=l AND resource_id=b.id AND resource_unit_id IS NOT DISTINCT FROM unit AND lower(btrim(name))=lower(name_value) AND start_page=lo AND end_page=hi) THEN RAISE EXCEPTION 'Topic already exists' USING ERRCODE='PT409'; END IF;
   entity:='topic-school-'||k::text;
   INSERT INTO public.resource_topics(id,organization_id,education_level,resource_id,resource_unit_id,name,start_page,end_page,sort_order) VALUES(entity,o,l,b.id,unit,name_value,lo,hi,coalesce((SELECT max(sort_order)+1 FROM public.resource_topics WHERE organization_id=o AND education_level=l AND resource_id=b.id),0));
  ELSIF op IN ('SAVE_RESOURCE_TEST','CORRECT_RESOURCE_TEST') THEN
   SELECT * INTO topic FROM public.resource_topics WHERE organization_id=o AND education_level=l AND resource_id=b.id AND id=p->>'topicId' FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Topic outside scope' USING ERRCODE='42501'; END IF;
   IF topic.resource_unit_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.resource_units WHERE organization_id=o AND education_level=l AND resource_id=b.id AND id=topic.resource_unit_id AND archived_at IS NULL) THEN RAISE EXCEPTION 'Unit unavailable' USING ERRCODE='42501'; END IF;
   n:=(p->>'number')::integer;q:=(p->>'questions')::integer;
   IF n IS NULL OR n NOT BETWEEN 1 AND 100000 OR q IS NULL OR q NOT BETWEEN 1 AND 10000 OR st IS NULL OR st NOT IN ('DRAFT','PUBLISHED') OR length(evidence)>500 OR (st='PUBLISHED' AND evidence IS NULL)
    OR (lo IS NULL)<>(hi IS NULL) OR (lo IS NOT NULL AND (b.start_page IS NULL OR b.end_page IS NULL OR lo<greatest(1,b.start_page,topic.start_page) OR hi>least(b.end_page,topic.end_page) OR hi<lo)) THEN RAISE EXCEPTION 'Invalid test or evidence' USING ERRCODE='22023'; END IF;
   IF op='CORRECT_RESOURCE_TEST' AND (p->>'testId' IS NULL OR st<>'PUBLISHED') THEN RAISE EXCEPTION 'Invalid correction' USING ERRCODE='22023'; END IF;
   IF p->>'testId' IS NULL THEN
    IF p->>'expectedRevision' IS NOT NULL THEN RAISE EXCEPTION 'Invalid revision' USING ERRCODE='22023'; END IF;
    INSERT INTO public.resource_tests(organization_id,education_level,resource_id,resource_topic_id,test_number,question_count,start_page,end_page,state,evidence_ref) VALUES(o,l,b.id,topic.id,n,q,lo,hi,st,evidence) RETURNING id::text INTO entity;
   ELSE
    SELECT * INTO oldtest FROM public.resource_tests WHERE organization_id=o AND education_level=l AND resource_id=b.id AND resource_topic_id=topic.id AND id=(p->>'testId')::uuid FOR UPDATE;
    IF NOT FOUND OR oldtest.state<>(CASE WHEN op='CORRECT_RESOURCE_TEST' THEN 'PUBLISHED' ELSE 'DRAFT' END) OR oldtest.revision IS DISTINCT FROM (p->>'expectedRevision')::integer OR oldtest.test_number<>n THEN RAISE EXCEPTION 'Test locked or changed' USING ERRCODE='PT409'; END IF;
    entity:=oldtest.id::text;
    IF op='CORRECT_RESOURCE_TEST' AND EXISTS(SELECT FROM education_private.catalogue_attempts ca WHERE ca.organization_id=o AND ca.education_level=l AND ca.test_id=oldtest.id) THEN RAISE EXCEPTION 'Test has independent results' USING ERRCODE='PT409'; END IF;
    IF op='CORRECT_RESOURCE_TEST' AND EXISTS(SELECT 1 FROM public.task_tests tt WHERE tt.organization_id=o AND tt.education_level=l AND tt.resource_id=b.id AND tt.resource_test_id=oldtest.id) THEN RAISE EXCEPTION 'Test used in homework' USING ERRCODE='PT409'; END IF;
    before_value:=jsonb_build_object('questions',oldtest.question_count,'startPage',oldtest.start_page,'endPage',oldtest.end_page,'state',oldtest.state,'revision',oldtest.revision,'evidence',oldtest.evidence_ref);
    after_value:=jsonb_build_object('questions',q,'startPage',lo,'endPage',hi,'state',st,'revision',oldtest.revision+1,'evidence',evidence);
    UPDATE public.resource_tests SET question_count=q,start_page=lo,end_page=hi,state=st,evidence_ref=evidence,revision=revision+1 WHERE organization_id=o AND education_level=l AND id=oldtest.id;
   END IF;
  ELSE
   IF v_kind IS NULL OR v_kind NOT IN ('CLASS','STUDENT','TEACHER') OR target IS NULL THEN RAISE EXCEPTION 'Invalid assignment' USING ERRCODE='22023'; END IF;
   IF op='ASSIGN_RESOURCE' THEN
    IF NOT EXISTS(SELECT 1 FROM education_private.admin_resource_targets(o,l,b) x WHERE x.kind=v_kind AND x.id=target) THEN RAISE EXCEPTION 'Target outside scope' USING ERRCODE='42501'; END IF;
    IF v_kind='CLASS' THEN
     SELECT id INTO entity FROM public.class_resource_assignments WHERE organization_id=o AND education_level=l AND resource_id=b.id AND class_id=target AND is_active ORDER BY id LIMIT 1;
     IF entity IS NULL THEN entity:='class-resource-'||k::text;INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by) VALUES(entity,o,l,target,b.id,a); ELSE changed:=false; END IF;
    ELSIF v_kind='STUDENT' THEN
     IF b.start_page IS NULL OR b.end_page IS NULL OR b.end_page<greatest(b.start_page,1) THEN RAISE EXCEPTION 'Resource page range required' USING ERRCODE='22023'; END IF;
     SELECT id INTO entity FROM public.student_resource_assignments WHERE organization_id=o AND education_level=l AND resource_id=b.id AND student_id=target AND is_active;
     IF entity IS NULL THEN entity:='student-resource-'||k::text;INSERT INTO public.student_resource_assignments(id,organization_id,education_level,student_id,resource_id,assigned_by,assigned_start_page,assigned_end_page) VALUES(entity,o,l,target,b.id,a,greatest(1,b.start_page),b.end_page); ELSE changed:=false; END IF;
    ELSE
     SELECT id INTO entity FROM public.teacher_resource_assignments WHERE organization_id=o AND education_level=l AND resource_id=b.id AND teacher_id=target AND is_active ORDER BY id LIMIT 1;
     IF entity IS NULL THEN entity:='teacher-resource-'||k::text;INSERT INTO public.teacher_resource_assignments(id,organization_id,education_level,teacher_id,resource_id,assigned_by) VALUES(entity,o,l,target,b.id,a); ELSE changed:=false; END IF;
    END IF;
   ELSE
    IF v_kind='CLASS' THEN UPDATE public.class_resource_assignments SET is_active=false,updated_at=now() WHERE organization_id=o AND education_level=l AND resource_id=b.id AND class_id=target AND id=p->>'assignmentId' AND is_active RETURNING id INTO entity;
    ELSIF v_kind='STUDENT' THEN UPDATE public.student_resource_assignments SET is_active=false,updated_at=now() WHERE organization_id=o AND education_level=l AND resource_id=b.id AND student_id=target AND id=p->>'assignmentId' AND is_active RETURNING id INTO entity;
    ELSE UPDATE public.teacher_resource_assignments SET is_active=false,updated_at=now() WHERE organization_id=o AND education_level=l AND resource_id=b.id AND teacher_id=target AND id=p->>'assignmentId' AND is_active RETURNING id INTO entity; END IF;
    IF entity IS NULL THEN RAISE EXCEPTION 'Assignment changed' USING ERRCODE='PT409'; END IF;
   END IF;
  END IF;
 END IF;
 IF changed AND op IN ('UPDATE_RESOURCE_UNIT','SET_RESOURCE_UNIT_ARCHIVED','UPDATE_RESOURCE_TOPIC','CORRECT_RESOURCE_TEST','SET_RESOURCE_TEST_ARCHIVED') THEN
  UPDATE public.resources SET updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND id=book;
 END IF;
 IF changed THEN INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload) VALUES(o,a,'ADMIN_SCHOOL_'||op,'RESOURCE',entity,jsonb_build_object('educationLevel',l,'requestId',k,'resourceId',book,'kind',v_kind,'targetId',target,'before',before_value,'after',after_value)); END IF;
 result:=jsonb_build_object('educationLevel',l,'requestId',k,'operation',op,'entityId',entity,'changed',changed,'replayed',false);
 INSERT INTO education_private.admin_school_write_receipts(organization_id,request_id,actor_id,education_level,payload_hash,result) VALUES(o,k,a,l,h,result);
 RETURN result;
END
$function$
;
CREATE OR REPLACE FUNCTION education_private.admin_school_resource_detail(o text, a text, l education_level, p_resource text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE b public.resources; result jsonb;
BEGIN
 IF l IS NULL OR NOT(l=ANY(education_private.admin_school_levels(o,a))) THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.resources WHERE organization_id=o AND education_level=l AND id=p_resource AND NOT is_deleted;
 IF NOT FOUND THEN RAISE EXCEPTION 'Resource unavailable' USING ERRCODE='42501'; END IF;
 WITH units AS MATERIALIZED (SELECT * FROM public.resource_units WHERE organization_id=o AND education_level=l AND resource_id=b.id ),
 topics AS MATERIALIZED (SELECT * FROM public.resource_topics WHERE organization_id=o AND education_level=l AND resource_id=b.id),
 tests AS MATERIALIZED (SELECT * FROM public.resource_tests WHERE organization_id=o AND education_level=l AND resource_id=b.id),
 targets AS MATERIALIZED (SELECT * FROM education_private.admin_resource_targets(o,l,b)),
 assignments AS MATERIALIZED (
 SELECT 'CLASS' kind,r.id,r.class_id target_id,c.name name FROM public.class_resource_assignments r JOIN public.classes c ON c.organization_id=o AND c.education_level=l AND c.id=r.class_id
 WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=b.id AND r.is_active
 UNION ALL SELECT 'STUDENT',r.id,r.student_id,u.display_name FROM public.student_resource_assignments r JOIN public.students s ON s.organization_id=o AND s.education_level=l AND s.id=r.student_id JOIN public.users u ON u.organization_id=o AND u.id=s.user_id
 WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=b.id AND r.is_active
 UNION ALL SELECT 'TEACHER',r.id,r.teacher_id,u.display_name FROM public.teacher_resource_assignments r JOIN public.teachers t ON t.organization_id=o AND t.education_level=l AND t.id=r.teacher_id JOIN public.users u ON u.organization_id=o AND u.id=t.user_id
 WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=b.id AND r.is_active)
 SELECT jsonb_build_object('educationLevel',l,'resourceId',b.id,'name',b.name,'publisher',b.publisher,'gradeLevel',b.grade_level,'subjectId',b.subject_id,'totalPages',b.total_pages,'startPage',b.start_page,'endPage',b.end_page,'version',education_private.admin_resource_version(b),'archived',b.is_archived,
 'pendingTaskCount',(SELECT count(*) FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.resource_id=b.id AND NOT t.is_deleted AND t.verification_status IS DISTINCT FROM 'VERIFIED'),
 'units',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'code',code,'name',name,'archived',archived_at IS NOT NULL) ORDER BY sort_order,id) FROM (SELECT * FROM units ORDER BY sort_order,id LIMIT 500) q),'[]'::jsonb),'unitCount',(SELECT count(*) FROM units),
 'topics',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'unitId',resource_unit_id,'startPage',start_page,'endPage',end_page) ORDER BY sort_order,id) FROM (SELECT * FROM topics ORDER BY sort_order,id LIMIT 1000) q),'[]'::jsonb),'topicCount',(SELECT count(*) FROM topics),
 'tests',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'topicId',resource_topic_id,'number',test_number,'questions',question_count,'startPage',start_page,'endPage',end_page,'state',state,'revision',revision,'evidence',evidence_ref,'used',EXISTS(SELECT 1 FROM public.task_tests tt WHERE tt.organization_id=o AND tt.education_level=l AND tt.resource_id=b.id AND tt.resource_test_id=q.id)) ORDER BY resource_topic_id,test_number,id) FROM (SELECT * FROM tests ORDER BY resource_topic_id,test_number,id LIMIT 3000) q),'[]'::jsonb),'testCount',(SELECT count(*) FROM tests),
 'targets',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',kind,'id',id,'name',name) ORDER BY kind,name,id) FROM (SELECT * FROM targets ORDER BY kind,name,id LIMIT 2000) q),'[]'::jsonb),'targetCount',(SELECT count(*) FROM targets),
 'assignments',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',kind,'id',id,'targetId',target_id,'name',name) ORDER BY kind,name,id) FROM (SELECT * FROM assignments ORDER BY kind,name,id LIMIT 2000) q),'[]'::jsonb),'assignmentCount',(SELECT count(*) FROM assignments))
 INTO result;
 RETURN result||jsonb_build_object('editions',coalesce((
  SELECT jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'previous',e.book_id=b.id) ORDER BY r.name,r.id)
  FROM education_private.resource_editions e JOIN public.resources r ON r.id=CASE WHEN e.book_id=b.id THEN e.previous_id ELSE e.book_id END
   AND r.organization_id=o AND r.education_level=l AND NOT r.is_deleted
  WHERE e.org=o AND e.level=l AND (e.book_id=b.id OR e.previous_id=b.id)
 ),'[]'::jsonb));
END
$function$
;