import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

const script = (direction, schema, apply = true) => execFileSync('python3',
  ['-B', 'homework074.py', direction, '--schema', schema, ...(apply ? ['--apply-script'] : [])],
  {encoding:'utf8'});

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
  async function reject(sql) {
    await assert.rejects(run(sql), /074: missing, ambiguous or incompatible teacher scope/);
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

  // The second layout is built only in this disposable database.
  for (const schema of ['education_private','public']) {
    if (schema === 'public') {
      await run('ALTER FUNCTION education_private.'+scope+' SET SCHEMA public');
      const {rows:[{ddl}]} = await db.query(`SELECT pg_get_functiondef(
        'education_private.portal_homework_can_approve(text,text,public.education_level,public.tasks)'::regprocedure) AS ddl`);
      await run(ddl.replaceAll('education_private.test_homework_teacher_scope(', 'public.test_homework_teacher_scope('));
    }
    await run(script('up',schema,false));
    await verify(schema,false);
    await run(script('up',schema));
    await verify(schema,true);
    await checkHomeworkAccess(true);
    await run(script('down',schema));
    await verify(schema,false);
    await checkHomeworkAccess(false);
    console.log('PASS 074 upgrade, approval, reversal, permissions:',schema);
  }
}
