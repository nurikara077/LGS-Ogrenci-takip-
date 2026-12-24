// Disposable integration rehearsal only. Never accept a connection string.
import {expectedReversal} from './check-074.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

const migration = file => readFileSync('../../supabase/migrations/'+file+'.sql','utf8');
const homework = direction => execFileSync('python3',
  ['-B','homework074.py',direction,'--schema','education_private','--apply-script'],{encoding:'utf8'});
const level = 'text,text,public.education_level';
const changes = [
  ['20261224071514_portal_rotate_password', ['public.education_portal_session_rotate_password(text,uuid,text,text,uuid)']],
  ['20261224073221_student_book_search', [`public.education_student_book_search(${level},text,text,integer)`,
    `education_private.student_book_search(${level},text,text,integer)`]],
  ['20261224074143_student_progress_snapshot', [`public.education_student_progress_snapshot(${level})`,
    `education_private.student_progress_snapshot(${level})`]]
];

export async function check098(db) {
  assert.equal(db.dataDir,'memory://');
  const run = sql => db.exec(sql);
  const rows = async sql => (await db.query(sql)).rows;
  const scalar = async expr => (await rows('SELECT '+expr+' AS v'))[0].v;
  const tx = sql => run('BEGIN;\n'+sql+'\nCOMMIT;');
  const service = sql => tx('SET LOCAL ROLE service_role;\n'+sql);
  const scope = 'test_homework_teacher_scope(text,text,text,text,text)';
  const ddl = await scalar(`pg_get_functiondef('education_private.${scope}'::regprocedure)`);
  await run(ddl.replace('FUNCTION education_private.', 'FUNCTION public.'));
  await run(`REVOKE ALL ON FUNCTION public.${scope} FROM PUBLIC,anon,authenticated;
    GRANT EXECUTE ON FUNCTION public.${scope} TO service_role;
    ALTER TABLE public.auth_credentials ADD PRIMARY KEY(user_id);
    ALTER TABLE public.tasks ALTER COLUMN is_deleted SET DEFAULT false;
    ALTER TABLE public.tasks ALTER COLUMN is_completed SET DEFAULT false;
    ALTER TABLE public.students ALTER COLUMN is_active SET DEFAULT true;
    ALTER TABLE public.teachers ALTER COLUMN is_active SET DEFAULT true;`);
  for (const file of ['20261220202057_teacher_class_topic_homework','20261221101935_teacher_book_progress',
    '20261221103458_teacher_student_page_colors','20261221111536_weekly_page_schedule',
    '20261222200215_student_test_coverage','20261222203045_unified_topic_assignment']) {
    await run(migration(file));
  }
  const oldSid = '00000000-0000-4000-8000-000000000098';
  const newSid = '00000000-0000-4000-8000-000000000099';
  const fake = c => 'pbkdf2$120000$'+c.repeat(32)+'$'+c.repeat(64);
  const pupil = "'org','s','MIDDLE_SCHOOL'";
  const teacher = "'org','t','MIDDLE_SCHOOL'";
  await tx(`
    UPDATE users SET display_name='Demo' WHERE organization_id='org';
    INSERT INTO subjects(id,organization_id,name,code,education_level,is_active) VALUES('math','org','Math','M','MIDDLE_SCHOOL',true);
    INSERT INTO classes(id,organization_id,name,grade_level,academic_year,education_level,is_active)
      VALUES('class','org','Demo',8,'2026','MIDDLE_SCHOOL',true);
    UPDATE students SET class_id='class', is_active=true WHERE id='p';
    INSERT INTO teachers(id,organization_id,user_id,branch_subject_id,education_level,is_active)
      VALUES('tp','org','t','math','MIDDLE_SCHOOL',true);
    INSERT INTO teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id,is_active)
      VALUES('rel','org','MIDDLE_SCHOOL','tp','class','math',true);
    INSERT INTO resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page,is_deleted,is_archived)
      VALUES('book','org','MIDDLE_SCHOOL',8,'math','Fixture 098',100,1,100,false,false);
    INSERT INTO class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by,is_active)
      VALUES('link','org','MIDDLE_SCHOOL','class','book','admin',true);
    INSERT INTO auth_credentials(user_id,password_hash,must_change_password) VALUES('s','${fake('a')}',true);`);
  await service(`DO $$ BEGIN
    IF public.education_portal_session_issue('s','${fake('a')}','${oldSid}',now()+interval '8 hours') IS NOT TRUE
      THEN RAISE EXCEPTION '098 initial session'; END IF;
    PERFORM public.education_teacher_homework_create(${teacher},jsonb_build_object(
      'requestId','${oldSid}','studentId','p','teacherId','tp','subjectId','math','taskType','QUESTION_TARGET',
      'title','Demo','taskDate',(now() AT TIME ZONE 'Europe/Istanbul')::date,'dueDate',(now() AT TIME ZONE 'Europe/Istanbul')::date,'targetQuestions',12));
  END $$;`);
  console.log('PASS 098 baseline');
  const schemas = "('public'::regnamespace,'education_private'::regnamespace)";
  const catalog = () => rows(`SELECT oid,proowner,proacl::text,proconfig,pg_get_functiondef(oid) AS ddl
    FROM pg_proc WHERE pronamespace IN ${schemas} AND prokind='f' ORDER BY oid`);
  const tables = () => rows(`SELECT oid,oid::regclass::text AS rel,relowner,relacl::text,relrowsecurity,
    relforcerowsecurity, (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.oid) FROM pg_policy p WHERE polrelid=c.oid) AS policies
    FROM pg_class c WHERE relnamespace IN ${schemas} AND relkind IN ('r','p') ORDER BY oid`);
  const initialTables = await tables();
  const data = () => rows(initialTables.map(({rel,oid}) =>
    `SELECT ${oid} AS id, count(*)::int AS n, md5(coalesce(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text)::text,'[]')) AS digest FROM ${rel} x`
  ).join(' UNION ALL ')+' ORDER BY id');
  const initial = await data();
  const before = await catalog();
  const helperState = () => rows(`SELECT oid,proowner,proacl::text,pg_get_functiondef(oid) AS ddl
    FROM pg_proc WHERE proname='test_homework_teacher_scope' ORDER BY oid`);
  const helpers = await helperState();
  assert.equal(helpers.length,2);
  for(const sig of changes.flatMap(([,sigs])=>sigs)) assert.equal(await scalar(`to_regprocedure('${sig}') IS NULL`),true);
  await run(homework('up'));
  for(const [file,sigs] of changes) {
    await tx(migration(file));
    for (const sig of sigs) {
      const fn = `'${sig}'::regprocedure`;
      assert.equal(await scalar(`has_function_privilege('service_role',${fn},'EXECUTE') AND
        NOT EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated','lgs_education_runtime')
          AND has_function_privilege(oid,${fn},'EXECUTE'))`),true,sig);
    }
  }
  assert.equal((await catalog()).length,before.length+5);
  assert.deepEqual(await tables(),initialTables);
  assert.deepEqual(await data(),initial);
  assert.deepEqual(await helperState(),helpers);
  console.log('PASS 074 -> 080 -> 081 -> 082, grants and unchanged baseline',initial.length,'tables');
  const sessionCheck = `IF public.education_portal_session_verify('s','${oldSid}') IS NOT FALSE
    OR public.education_portal_session_verify('s','${newSid}') IS NOT TRUE
    THEN RAISE EXCEPTION '098 session state'; END IF;`;
  const task = 'task-portal-'+oldSid;
  await service(`DO $$ DECLARE snap jsonb; book jsonb; d date:=(now() AT TIME ZONE 'Europe/Istanbul')::date;
  BEGIN
    IF public.education_portal_session_rotate_password('s','${oldSid}','${fake('a')}','${fake('b')}','${newSid}') IS DISTINCT FROM 'session'
      THEN RAISE EXCEPTION '098 rotation'; END IF;
    ${sessionCheck}
    book:=public.education_student_book_search(${pupil},'Fixture','math',0);
    IF book#>>'{resources,0,id}' IS DISTINCT FROM 'book' THEN RAISE EXCEPTION '098 search'; END IF;
    snap:=public.education_student_progress_snapshot(${pupil});
    IF snap#>>'{progress,overall,approved}' IS DISTINCT FROM '0' THEN RAISE EXCEPTION '098 baseline progress'; END IF;
    BEGIN
      PERFORM public.education_teacher_homework_approval(${pupil},'${task}','PENDING',true);
      RAISE EXCEPTION '098 pupil approved';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    PERFORM public.education_teacher_homework_approval(${teacher},'${task}','PENDING',true);
    PERFORM public.education_teacher_homework_create(${teacher},jsonb_build_object(
      'requestId','${newSid}','studentId','p','teacherId','tp','subjectId','math','taskType','FREE_TASK',
      'title','Prior','taskDate',d,'dueDate',d,'priorWork',true));
    snap:=public.education_student_progress_snapshot(${pupil});
    IF snap#>>'{progress,overall,approved}' IS DISTINCT FROM '2'
      OR snap#>>'{progress,weekly,approved}' IS DISTINCT FROM '2'
      OR snap-'progress' IS DISTINCT FROM public.education_student_portal_snapshot(${pupil})
      OR public.education_student_book_search(${pupil},'Fixture','math',0) IS DISTINCT FROM book
      THEN RAISE EXCEPTION '098 combined results'; END IF;
  END $$;`);
  const written = await data();
  assert.notDeepEqual(written,initial);
  assert.equal(await scalar("(SELECT count(*)::int FROM tasks WHERE verification_note LIKE 'DIRECT_074:%')"),2);
  console.log('PASS combined session, search, approval, prior work, progress and student denial');
  // 099: the guarded 074 reversal must succeed before removing any student API.
  // Keep the full rehearsal atomic, including a failure in a later RESTRICT.
  const down = homework('down');
  assert.match(down,/COMMIT;\s*$/);
  const removals = [...changes].reverse().flatMap(([,sigs]) =>
    sigs.map(sig => 'DROP FUNCTION '+sig+' RESTRICT;')).join('\n');
  const combined = down.replace(/COMMIT;\s*$/,removals+'\nCOMMIT;');
  const upgraded = await catalog();
  const progress = () => scalar(`public.education_student_progress_snapshot(${pupil})->'progress'`);
  async function blocked(sql, expected) {
    const contents = await data();
    const summary = await progress();
    assert.equal(summary.overall.approved,expected);
    assert.equal(summary.weekly.approved,expected);
    try {
      await assert.rejects(run(sql),{code:'P7099'});
    } finally {
      await run('ROLLBACK');
    }
    assert.deepEqual(await catalog(),upgraded);
    assert.deepEqual(await tables(),initialTables);
    assert.deepEqual(await data(),contents);
    assert.deepEqual(await progress(),summary);
    await service(`DO $$ BEGIN ${sessionCheck} END $$;`);
  }
  await blocked(combined,2);
  assert.deepEqual(await data(),written);
  console.log('PASS 099 blocked full reversal, preserved approvals, progress, sessions and APIs');

  // Only the synthetic teacher may undo these fixture decisions via the current API.
  // The rollback itself must never clear markers or alter student evidence.
  const undo = id => service(`SELECT public.education_teacher_homework_approval(
    ${teacher},'${id}','VERIFIED',false);`);
  await undo(task);
  await blocked(down,1);
  console.log('PASS 099 prior work alone blocks standalone 074 reversal');
  await undo('task-prior-'+newSid);
  const safe = await data();
  assert.equal((await progress()).overall.approved,0);
  assert.equal(await scalar("(SELECT count(*)::int FROM tasks WHERE verification_note IS NOT NULL OR is_completed)"),0);
  await run(combined);
  assert.deepEqual(await catalog(),expectedReversal(before,'ddl'));
  assert.deepEqual(await tables(),initialTables);
  assert.deepEqual(await data(),safe);
  await service(`DO $$ BEGIN
    ${sessionCheck}
    IF public.education_student_portal_snapshot(${pupil})->>'taskCount' IS DISTINCT FROM '2'
      THEN RAISE EXCEPTION '099 original snapshot'; END IF;
  END $$;`);
  console.log('PASS 099 safe reversal with no protected decisions, tables and functions including prior-work refusal',safe.length,before.length);
}
