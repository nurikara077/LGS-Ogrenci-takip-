// Run from database/release. No external database or credentials.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {preparePortal} from './portal-test-setup.mjs';

const target = process.argv.includes('--check-145');
const db = new PGlite('memory://');
const run = sql => db.exec(sql);
const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const migration = name => read('../../supabase/migrations/' + name + '.sql');

function functionDDL(path, name) {
  const sql = read(path);
  const start = sql.indexOf('CREATE OR REPLACE FUNCTION education_private.' + name + '(');
  assert.ok(start >= 0, name);
  const match = sql.slice(start).match(/^[\s\S]*?^\$function\$\s*;/m);
  assert.ok(match, name);
  return match[0];
}

async function install() {
  await run(await preparePortal(run));
  if (!target) {
    // As in check-098, keep both teacher scope helpers for the historical staging path.
    const scope = 'test_homework_teacher_scope(text,text,text,text,text)';
    const {rows} = await db.query("SELECT pg_get_functiondef($1::regprocedure) AS ddl", ['education_private.' + scope]);
    await run(rows[0].ddl.replace('FUNCTION education_private.', 'FUNCTION public.'));
    await run(`
      REVOKE ALL ON FUNCTION public.${scope} FROM PUBLIC,anon,authenticated;
      GRANT EXECUTE ON FUNCTION public.${scope} TO service_role;
    `);
  }
  await run(`
    ALTER TABLE public.auth_credentials ADD PRIMARY KEY(user_id);
  `);
  assert.equal(db.dataDir, 'memory://');
  await run("BEGIN; SET LOCAL test.disposable_143='memory-only';\n" + read('fixture-143.sql') + '\nCOMMIT;');
  await run(functionDDL('../../docs/schema-recovery/staging/functions-education_private.sql','can_manage_account_access'));
  await run(functionDDL('../../docs/staging-migrations/teacher_assignment_effective_access.sql','set_account_access'));
  await run(`REVOKE ALL ON FUNCTION education_private.can_manage_account_access(text,text),
    education_private.set_account_access(text,text,text,public.education_level[],public.education_level[])
    FROM PUBLIC,anon,authenticated`);

  for (const name of [
    '20261220202057_teacher_class_topic_homework',
    '20261221101935_teacher_book_progress',
    '20261221103458_teacher_student_page_colors',
    '20261221111536_weekly_page_schedule',
    '20261222200215_student_test_coverage',
    '20261222203045_unified_topic_assignment',
    // The generated 074 upgrade already includes protection. Replay the original before 102.
    '20261223081055_teacher_direct_prior_work',
  ]) {
    if (target && name.startsWith('20261223081055')) {
      await run(execFileSync('python3', ['-B','homework074.py','up','--schema','education_private','--apply-script'], {encoding:'utf8'}));
    } else await run(migration(name));
  }

  for (const name of [
    '20261224071514_portal_rotate_password',
    '20261224073221_student_book_search',
    '20261224074143_student_progress_snapshot',
    '20261224191237_protect_pending_homework_writers',
    '20261225093000_selected_topic_recipients',
    '20261225110000_legacy_topic_exact_pages',
    '20261225123000_legacy_group_removal',
    '20261225160000_partial_class_homework_delete',
    '20261226193000_weekly_task_pages',
    '20261226224500_week_pages',
    '20261227094000_lgs_individual_points',
    '20261227100500_yks_individual_points',
    '20261227103317_teacher_catalogue_test_count',
  ]) {
    // The private 074 generator already includes 102. Stop at the pre-122 target.
    if (target && name.startsWith('20261224191237')) continue;
    if (target && name.startsWith('20261226193000')) break;
    const sql = migration(name);
    if (name.startsWith('20261225160000_')) {
      // Rehearse the original Windows checkout and reject unrelated changes.
      const prior = migration('20261225123000_legacy_group_removal');
      const start = prior.indexOf('CREATE OR REPLACE FUNCTION education_private.portal_homework_manage_group');
      assert.ok(start >= 0);
      const definition = prior.slice(start).split('$function$;')[0] + '$function$;';
      await run('BEGIN');
      try {
        await run(definition.replaceAll('\n','\r\n'));
        await run(sql);
      } finally {
        await run('ROLLBACK');
      }
      await run('BEGIN');
      try {
        await run(definition.replace('DECLARE seed', '-- unexpected change\nDECLARE seed'));
        await assert.rejects(run(sql), /Group resolver changed/);
      } finally {
        await run('ROLLBACK');
      }
      console.log('PASS 111 CRLF and unexpected body rejection');
    }
    await run('BEGIN;\n' + sql + '\nCOMMIT;');
  }
  // Staging reference, 27 Dec 2026. Ignore line endings and the equivalent helper namespace.
  const expected = {
    "portal_homework_can_approve": "6572ac25443578acb6fffa333d15e55b",
    "portal_homework_manage_group": "3ee01279613e76269c7fda1b23380369",
    "teacher_homework_approval": "b2c03185a576db7ab2d85e346ec5925e",
    "teacher_homework_create": "11819638237355f1c7d8d9d74df1b9e8",
    "teacher_homework_manage": "93747b04862c2f23b71ca2d6bd42719d",
    "teacher_homework_management": "584ec02653a02010a057bcc28ecff545"
  };
  const result = await db.query(`
    SELECT proname, md5(replace(replace(prosrc,chr(13),''),
      'public.test_homework_teacher_scope(','education_private.test_homework_teacher_scope(')) AS body
    FROM pg_proc WHERE pronamespace='education_private'::regnamespace AND proname = ANY($1::text[])
  `, [Object.keys(expected)]);
  assert.equal(result.rows.length, Object.keys(expected).length);
  assert.deepEqual(Object.fromEntries(result.rows.map(r => [r.proname,r.body])), expected);
  console.log('PASS 102, 111 and six staging function bodies');
}

async function testPortal() {
  const dir = '../../tests/sql/teacher-school-access';
  const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  assert.ok(files.length >= 31);
  let passed = 0;
  for (const file of files) {
    try {
      const sql = read(dir + '/' + file);
      await run(/^BEGIN;$/mi.test(sql) ? sql : 'BEGIN;\n' + sql);
      ++passed;
      console.log('PASS', file);
    } catch (err) {
      console.error('FAIL', file, err.code, err.message.slice(0,150));
    } finally {
      await run('ROLLBACK');
    }
  }
  console.log(passed + '/' + files.length);
  assert.equal(passed, files.length);
}

try {
  await install();
  if (target) {
    const {rehearse} = await import('./check-145.mjs');
    await rehearse(db);
  } else {
    // This in-memory baseline omits the two test page fields, like the 146 snapshot.
    // Keep the pre-122 rehearsal above intact. The staging variant expects another body.
    await run(read('../reconcile/20261228163900_snapshot_assignment_catalog.sql'));
    await testPortal();
  }
} finally {
  await db.close();
}
