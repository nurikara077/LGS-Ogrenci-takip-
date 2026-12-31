// Run from the project root with @electric-sql/pglite available. No database URL.
const {PGlite} = require('@electric-sql/pglite');
const assert = require('node:assert/strict');
const read = name => require('node:fs').readFileSync('supabase/migrations/'+name+'.sql','utf8');

async function run() {
  const db = new PGlite('memory://');
  try {
    await db.exec(`
      create schema education_private; create role lgs_education_runtime; create role anon; create role authenticated; create role service_role;
      create table users(id text,organization_id text,role text,is_active boolean);
      insert into users values('u','o','TEACHER',true);
      create table teachers(id text,user_id text,organization_id text,branch_subject_id text,is_active boolean);
      insert into teachers values('t','u','o','m',true);
      create table students(id text,organization_id text,class_id text,is_active boolean);
      insert into students values('a','o','c',true),('b','o','c',true);
      create table subjects(id text,organization_id text,is_active boolean);
      insert into subjects values('m','o',true);
      create table teacher_class_relations(organization_id text,teacher_id text,class_id text,subject_id text,is_active boolean);
      insert into teacher_class_relations values('o','t','c','m',true);
      create table class_task_assignment_requests(organization_id text,idempotency_key text,response jsonb);
      insert into class_task_assignment_requests values('o','group','{"tasks":[{"id":"a"},{"id":"b"}]}');
      create table study_records(organization_id text,task_id text,is_deleted boolean);
      create table tasks(id text,student_id text,teacher_id text default 't',organization_id text default 'o',
        subject_id text default 'm',status text default 'PLANNED',verification_status text default 'PENDING',
        student_completed_at timestamp,teacher_verified_at timestamp,verified_by text,verification_note text,
        is_deleted boolean default false,is_completed boolean default false,updated_at timestamp,
        title text,task_date date,due_date date,task_type text,weekly_plan_id text,resource_id text,resource_topic_id text,
        target_question_count int,target_duration_minutes int,start_page int,end_page int);
      insert into tasks(id,student_id) values('a','a'),('b','b'),('other','b');
    `);
    await db.exec(read('202611180001_atomic_class_task_assignment_edits'));
    const migration = read('20261231110000_class_decision_locks');
    await db.exec(migration);
    await db.exec(migration);
    const edit = `select update_class_tasks_atomic('u','o','group',array['a','b'],
      '[{"taskIds":["a","b"],"updates":{"title":"New"}}]')`;
    const remove = "select delete_class_tasks_atomic('u','o','group',array['a','b'])";
    const snapshot = async () => (await db.query('select * from tasks order by id')).rows;
    for (const change of [
      "status='IN_PROGRESS'", "verification_status='REJECTED',verification_note='retry'",
      "verification_status='VERIFIED'", "student_completed_at=now()", "teacher_verified_at=now()", null,
    ]) {
      await db.exec('begin');
      await db.exec(change ? "update tasks set "+change+" where id='b'" : "insert into study_records values('o','b',false)");
      const before = await snapshot();
      for (const call of [edit,remove]) {
        await db.exec('savepoint attempt');
        await assert.rejects(db.query(call), /TASK_CLASS_ASSIGNMENT_COMPLETION_LOCKED/);
        await db.exec('rollback to attempt');
        assert.deepEqual(await snapshot(),before);
      }
      await db.exec('rollback');
    }
    await db.exec("insert into study_records values('o','b',true),('o','other',false)");
    await db.query(edit);
    assert.deepEqual((await snapshot()).map(t=>t.title),['New','New',null]);
    await db.query(remove);
    assert.deepEqual((await snapshot()).map(t=>t.is_deleted),[true,true,false]);
    console.log('195 OK: 12 blocked writes and 2 successful operations');
    // Real approval routine, with isolated visibility/level providers.
    await db.exec(`
      create type education_level as enum ('MIDDLE_SCHOOL');
      alter table tasks add education_level education_level default 'MIDDLE_SCHOOL';
      alter table students add education_level education_level default 'MIDDLE_SCHOOL', add user_id text default 'p';
      alter table users add display_name text default 'Teacher';
      create table audit_logs(organization_id text,user_id text,action text,entity_type text,entity_id text,payload jsonb);
      create table notifications(id text,organization_id text,user_id text,education_level education_level,
        related_student_id text,related_task_id text,type text,title text,message text);
      create function education_private.teacher_assignment_levels(text,text) returns education_level[]
        language sql as $$select array['MIDDLE_SCHOOL']::public.education_level[]$$;
      create function education_private.portal_visible_homework(text,text,education_level)
        returns table(task_id text,can_approve boolean) language sql as $$select 'other'::text,true$$;
      update tasks set is_completed=true,status='COMPLETED',student_completed_at=now() where id='other';
    `);
    const approval = read('20261224191237_protect_pending_homework_writers')
      .match(/CREATE OR REPLACE FUNCTION education_private\.teacher_homework_approval\([\s\S]*?\$function\$\s*;/)[0];
    await db.exec(approval);
    const approve = "select education_private.teacher_homework_approval('o','u','MIDDLE_SCHOOL','other','PENDING',true)";
    await db.query(approve);
    await assert.rejects(db.query(approve),e=>e.code==='PT409');
    await db.query("select education_private.teacher_homework_approval('o','u','MIDDLE_SCHOOL','other','VERIFIED',false)");
    // Legacy rejection fixture and the state reset used by a student write.
    await db.exec("update tasks set verification_status='REJECTED',verified_by='u',teacher_verified_at=now(),verification_note='retry' where id='other'");
    const submit = "update tasks set verification_status='PENDING',verified_by=null,teacher_verified_at=null,verification_note=null where id='other'";
    await db.exec('begin;'+submit+';rollback');
    const history = async () => (await db.query('select task_id,reviewer_id,note from education_private.task_rejection_archive')).rows;
    assert.deepEqual(await history(),[]);
    await db.exec(submit);
    await db.exec(submit);
    await db.query(approve);
    assert.deepEqual(await history(),[{task_id:'other',reviewer_id:'u',note:'retry'}]);
    assert.equal((await db.query("select has_table_privilege('authenticated','education_private.task_rejection_archive','select') as allowed")).rows[0].allowed,false);
    assert.deepEqual((await db.query('select action from audit_logs order by action')).rows.map(r=>r.action),
      ['TASK_APPROVAL_REVOKED','TASK_VERIFIED','TASK_VERIFIED']);
    console.log('195 OK: approval, stale request, revoke, rejection archive, rollback, retry and reapproval');
  } finally { await db.close(); }
}
run().catch(e=>{console.error(e.message,e.where);process.exitCode=1;});
