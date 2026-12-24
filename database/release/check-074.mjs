import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const script = (direction, schema, apply = true) => execFileSync('python3',
  ['-B', 'homework074.py', direction, '--schema', schema, ...(apply ? ['--apply-script'] : [])],
  {encoding:'utf8'});

// Only the legacy create routine gains a rejection for priorWork after rollback.
export function expectedReversal(records, field) {
  const anchor = '  IF task_id IS NULL OR kind IS NULL';
  const refusal = `  -- 101: never reinterpret a retried prior-work request as a regular assignment.
  IF p_input->'priorWork'='true'::jsonb THEN
    RAISE EXCEPTION 'Prior work unavailable after reversal' USING ERRCODE='PT409';
  END IF;
`;
  const expected = structuredClone(records);
  const matches = expected.filter(r=>r[field].includes(anchor) && r[field].includes('task-portal-'));
  assert.equal(matches.length,1);
  if (!matches[0][field].includes(refusal))
    matches[0][field] = matches[0][field].replace(anchor,refusal+anchor);
  return expected;
}

export async function check074(db, checkHomeworkAccess) {
  assert.equal(db.dataDir, 'memory://');
  const run = sql => db.exec(sql);
  const scope = 'test_homework_teacher_scope(text,text,text,text,text)';
  const signatures = async () => (await db.query(`
    SELECT oid, proowner, proacl::text, prosecdef, proconfig FROM pg_proc
    WHERE pronamespace='education_private'::regnamespace
    AND proname IN ('portal_homework_can_approve','teacher_homework_create','teacher_homework_approval')
    ORDER BY oid`)).rows;
  const baseline = await signatures();
  assert.equal(baseline.length, 3);
  async function verify(schema, upgraded) {
    assert.deepEqual(await signatures(), baseline);
    const {rows:[{body}]} = await db.query(`SELECT prosrc AS body FROM pg_proc
      WHERE pronamespace='education_private'::regnamespace AND proname='portal_homework_can_approve'`);
    assert.equal(body.split(schema+'.test_homework_teacher_scope(').length-1, upgraded ? 2 : 1);
    assert.equal(body.includes('DIRECT_074:'), upgraded);
  }
  async function reject(sql, reason = /074: missing, ambiguous or incompatible teacher scope/) {
    await assert.rejects(run(sql), reason);
    await run('ROLLBACK');
  }
  await reject(script('up','public'));
  await run(`CREATE FUNCTION public.test_homework_teacher_scope(text,text,text,text,text)
    RETURNS boolean LANGUAGE sql AS 'SELECT false'`);
  await reject(script('up','education_private'));
  await run('DROP FUNCTION public.'+scope);
  await run('ALTER FUNCTION education_private.'+scope+' RENAME TO scope_unavailable');
  await reject(script('up','education_private'));
  await run('ALTER FUNCTION education_private.scope_unavailable(text,text,text,text,text) RENAME TO test_homework_teacher_scope');

  const helpers = async () => (await db.query(`
    SELECT oid, pg_get_functiondef(oid) AS ddl, proowner, proacl::text, proconfig,
           has_function_privilege('service_role',oid,'EXECUTE') AS service
    FROM pg_proc WHERE proname='test_homework_teacher_scope' ORDER BY oid`)).rows;
  const bodies = async () => (await db.query(`
    SELECT oid, prosrc FROM pg_proc WHERE pronamespace='education_private'::regnamespace
    AND proname IN ('portal_homework_can_approve','teacher_homework_create','teacher_homework_approval')
    ORDER BY oid`)).rows;
  async function exercise(schema, dual = false) {
    const before = await helpers();
    const original = await bodies();
    assert.equal(before.length, dual ? 2 : 1);
    if (dual) {
      assert.deepEqual(before.map(h => h.service).sort(), [false, true]);
      await reject(script('up',schema==='public'?'education_private':'public'), /074: unexpected portal/);
    }
    await run(script('up',schema,false));
    await verify(schema,false);
    assert.deepEqual(await bodies(), original);
    if (schema==='public' && !dual) {
      // Recreate the historical 074 installation only in this disposable fixture.
      await run(readFileSync('../../supabase/migrations/20261223081055_teacher_direct_prior_work.sql','utf8'));
      await reject(script('down',schema), /074: unexpected portal/);
      const legacy = await bodies();
      await run(script('protect',schema,false));
      assert.deepEqual(await bodies(),legacy);
      await run(script('protect',schema));
      await reject(script('protect',schema), /074: unexpected portal/);
      console.log('PASS 101 existing 074 protection, dry run and repeat refusal');
    } else {
      await run(script('up',schema));
    }
    await verify(schema,true);
    assert.deepEqual(await helpers(), before);
    await checkHomeworkAccess(true);
    if (dual) {
      await reject(script('up',schema), /074: unexpected portal/);
      await reject(script('down',schema==='public'?'education_private':'public'), /074: unexpected portal/);
    }
    await run(script('down',schema));
    await verify(schema,false);
    assert.deepEqual(await helpers(), before);
    assert.deepEqual(await bodies(), expectedReversal(original,'prosrc'));
    await checkHomeworkAccess(false);
    console.log('PASS 074 upgrade, approval, reversal, permissions:',dual?'dual':'single',schema);
  }
  await exercise('education_private');
  // Reproduce the two distinct grants in the disposable database only.
  const [{ddl}] = await helpers();
  await run(ddl.replace('FUNCTION education_private.', 'FUNCTION public.'));
  await run(`REVOKE ALL ON FUNCTION public.${scope} FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.${scope} TO service_role`);
  await run('ALTER FUNCTION public.'+scope+' VOLATILE');
  await reject(script('up','education_private'));
  await run('ALTER FUNCTION public.'+scope+' STABLE');
  await exercise('education_private',true);
  const {rows:[{approval}]} = await db.query(`SELECT pg_get_functiondef(
    'education_private.portal_homework_can_approve(text,text,public.education_level,public.tasks)'::regprocedure) AS approval`);
  await run(approval.replaceAll('education_private.test_homework_teacher_scope(', 'public.test_homework_teacher_scope('));
  await exercise('public',true);
  await run('ALTER FUNCTION education_private.'+scope+' RENAME TO scope_unavailable');
  await exercise('public');
}
