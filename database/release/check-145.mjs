// Disposable pre-122 model only. No URL, client credentials or remote writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n','\n');
const scripts = [
  '20261226193000_weekly_task_pages',
  '20261227094000_lgs_individual_points',
  '20261227100500_yks_individual_points',
  '20261227103317_teacher_catalogue_test_count',
].map(name => read('../../supabase/migrations/' + name + '.sql'));
const weekly = [
  'public.education_student_weekly_page', 'public.education_teacher_weekly_page',
  'education_private.student_weekly_page', 'education_private.teacher_weekly_page',
];
const changed = ['teacher_exam_preview','student_portal_snapshot','teacher_resource_preview']
  .map(name => 'education_private.' + name);

export async function rehearse(db) {
  assert.equal(db.dataDir,'memory://');
  const run = sql => db.exec(sql);
  const rows = async sql => (await db.query(sql)).rows;
  const tx = async (sql, commit = true) => {
    await run('BEGIN');
    try {
      await run(sql);
      await run(commit ? 'COMMIT' : 'ROLLBACK');
    } catch (e) {
      await run('ROLLBACK');
      throw e;
    }
  };
  // Target differences documented in 113. This is not a copy of the backup.
  await tx(`
    ALTER TABLE public.audit_logs ALTER id TYPE uuid USING id::uuid, ALTER id SET DEFAULT gen_random_uuid();
    ALTER TABLE public.tasks ALTER assigned_date SET DEFAULT CURRENT_DATE, ALTER assigned_date SET NOT NULL;
    ALTER TABLE public.exam_result_imports ALTER content_fingerprint SET NOT NULL;
    INSERT INTO public.subjects(id,organization_id,education_level,name,code) VALUES ('math','org','MIDDLE_SCHOOL','Math','M');
    INSERT INTO public.tasks(id,organization_id,subject_id,student_id,education_level,task_type,title,task_date,status,verification_status)
      VALUES ('keep','org','math','p','MIDDLE_SCHOOL','FREE_TASK','Synthetic',current_date,'PLANNED','PENDING');
    INSERT INTO public.study_records(id,organization_id,subject_id,student_id,education_level,task_id,studied_on,actual_question_count)
      VALUES ('keep-study','org','math','p','MIDDLE_SCHOOL','keep',current_date,7);
    INSERT INTO public.exam_result_imports(id,organization_id,education_level,content_fingerprint)
      VALUES ('00000000-0000-4000-8000-000000000145','org','MIDDLE_SCHOOL',repeat('1',64));
    INSERT INTO public.student_exam_results(organization_id,education_level,student_id,import_id,subject_scores)
      VALUES ('org','MIDDLE_SCHOOL','p','00000000-0000-4000-8000-000000000145','[]');
  `);
  const objects = await rows(`SELECT format('%I.%I',n.nspname,c.relname) AS name
    FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
    WHERE n.nspname IN ('public','education_private') AND c.relkind='r' ORDER BY 1`);
  const data = () => rows(objects.map(({name}) =>
    `SELECT '${name}' AS name, count(*)::int AS n, jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t))::text AS contents FROM ${name} t`
  ).join(' UNION ALL ') + ' ORDER BY 1');
  const permissions = () => rows(`
    SELECT n.nspname,c.relname,c.relowner,c.relacl::text,c.relrowsecurity,c.relforcerowsecurity,
      (SELECT jsonb_agg(to_jsonb(p) ORDER BY polname)::text FROM pg_policy p WHERE p.polrelid=c.oid) policies
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname IN ('public','education_private') AND c.relkind IN ('r','v','S') ORDER BY 1,2`);
  const routines = () => rows(`
    SELECT n.nspname||'.'||p.proname AS name, p.oid::regprocedure::text AS signature,
      pg_get_functiondef(p.oid) AS ddl, p.proowner,p.proacl::text,p.prosecdef,p.proconfig,
      has_function_privilege('anon',p.oid,'EXECUTE') AS anon,
      has_function_privilege('authenticated',p.oid,'EXECUTE') AS auth,
      has_function_privilege('service_role',p.oid,'EXECUTE') AS service
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname IN ('public','education_private') AND p.prokind='f' ORDER BY 1,2`);
  const before = await routines(), original = await data(), acl = await permissions();
  const check = async () => {
    assert.deepEqual(await data(), original);
    assert.deepEqual(await permissions(), acl);
  };
  console.log('baseline', objects.length, original.reduce((n,x)=>n+x.n,0),before.length);
  // Fail in the middle of the batch and verify that no partial upgrade remains.
  await assert.rejects(tx(scripts.slice(0,2).join('\n') + '\nSELECT 1/0;'), {code:'22012'});
  await check();
  assert.deepEqual(await routines(),before);
  console.log('PASS interrupted upgrade');
  const forward = scripts.join('\n');
  await tx(forward,false);
  await check();
  assert.deepEqual(await routines(),before);
  await tx(forward);
  await check();
  const after = await routines();
  const added = after.filter(f=>weekly.includes(f.name));
  assert.deepEqual(added.map(f=>f.name).sort(),[...weekly].sort());
  for (const f of added) {
    assert.ok(f.service && !f.anon && !f.auth);
    assert.equal(f.prosecdef,f.name.startsWith('education_private.'));
  }
  const existing = after.filter(f=>!weekly.includes(f.name));
  const grants = list => list.map(({ddl,...rest})=>rest);
  assert.deepEqual(grants(existing),grants(before));
  assert.deepEqual(existing.filter((f,i)=>f.ddl!==before[i].ddl).map(f=>f.name).sort(),[...changed].sort());
  console.log('forward and grants OK');
  for (const name of ['week-pages','weekly-pages','exam-analytics','resource-scope']) {
    let sql = read('../../tests/sql/teacher-school-access/'+name+'.sql');
    if (name==='exam-analytics') {
      sql = sql.replace('pdf_sha256,created_by) VALUES(imp,','pdf_sha256,created_by,content_fingerprint) VALUES(imp,')
        .replace("repeat('a',64),a);","repeat('a',64),a,repeat('2',64));");
    }
    if (name==='exam-analytics') {
      const anchor = "  IF public.education_school_exam_analytics(o,t,h,p)#>>'{rows,0,result,points,SAY}'";
      assert.ok(sql.includes(anchor));
      sql = sql.replace(anchor, `  IF NOT EXISTS (
        SELECT FROM jsonb_array_elements(public.education_teacher_exam_preview(o,t,h,p1)->'results') result
        WHERE result#>>'{yksPoints,SAY}'='415.12345'
      ) OR NOT EXISTS (
        SELECT FROM jsonb_array_elements(public.education_student_progress_snapshot(o,u1,h)#>'{exams,results}') result
        WHERE result#>>'{yksPoints,SAY}'='415.12345'
      ) THEN RAISE EXCEPTION 'Individual AYT score missing'; END IF;
` + anchor);
    }
    if (/^BEGIN;$/m.test(sql)) await run(sql);
    else await tx(sql,false);
    console.log('PASS',name);
  }
  await check();
  assert.deepEqual(await routines(),after);
  // Restore exact bodies from this instance. Wrappers must be dropped first.
  const reverse = [...weekly.map(name=>'DROP FUNCTION '+added.find(f=>f.name===name).signature+';'),
    ...before.filter(f=>changed.includes(f.name)).map(f=>f.ddl+';')].join('\n');
  await assert.rejects(tx(reverse + '\nSELECT 1/0;'), {code:'22012'});
  await check();
  assert.deepEqual(await routines(),after);
  console.log('PASS interrupted reversal');
  await tx(reverse);
  await check();
  assert.deepEqual(await routines(),before);
  console.log('reverse OK');
  await tx(forward);
  await check();
  assert.deepEqual(await routines(),after);
  console.log('reapply OK');
}
