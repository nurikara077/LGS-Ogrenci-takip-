// Real lock rehearsal. Always create an isolated loopback cluster, never use a supplied database.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:net';
import {once} from 'node:events';
import pg from 'pg';
import {preparePortal} from './portal-test-setup.mjs';

const homework = direction => execFileSync('python3',
  ['-B','homework074.py',direction,'--schema','education_private','--apply-script'],{encoding:'utf8'});
const progress = "public.education_student_progress_snapshot('org','s','MIDDLE_SCHOOL')";
const runAsTeacher = 'BEGIN; SET LOCAL ROLE service_role';
const value = async (db,expr) => (await db.query('SELECT '+expr+' AS v')).rows[0].v;
const fixture = async db => {
  await db.query(await preparePortal(sql=>db.query(sql)));
  const scope='test_homework_teacher_scope(text,text,text,text,text)';
  const ddl=await value(db,`pg_get_functiondef('education_private.${scope}'::regprocedure)`);
  await db.query(ddl.replace('FUNCTION education_private.','FUNCTION public.'));
  await db.query(`REVOKE ALL ON FUNCTION public.${scope} FROM PUBLIC,anon,authenticated;
    GRANT EXECUTE ON FUNCTION public.${scope} TO service_role;
    UPDATE users SET display_name='Demo' WHERE organization_id='org';
    INSERT INTO subjects(id,organization_id,name,code,education_level,is_active) VALUES('math','org','Math','M','MIDDLE_SCHOOL',true);
    INSERT INTO classes(id,organization_id,name,grade_level,academic_year,education_level,is_active)
      VALUES('class','org','Demo',8,'2026','MIDDLE_SCHOOL',true);
    UPDATE students SET class_id='class', is_active=true WHERE id='p';
    INSERT INTO teachers(id,organization_id,user_id,branch_subject_id,education_level,is_active)
      VALUES('tp','org','t','math','MIDDLE_SCHOOL',true);
    INSERT INTO teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id,is_active)
      VALUES('rel','org','MIDDLE_SCHOOL','tp','class','math',true);`);
  await db.query(homework('up'));
  await db.query(readFileSync('../../supabase/migrations/20261224074143_student_progress_snapshot.sql','utf8'));
  await db.query(`${runAsTeacher};
    SELECT public.education_teacher_homework_create('org','t','MIDDLE_SCHOOL',jsonb_build_object(
      'requestId','00000000-0000-4000-8000-000000000100','studentId','p','teacherId','tp','subjectId','math',
      'taskType','QUESTION_TARGET','title','Demo','taskDate',(now() AT TIME ZONE 'Europe/Istanbul')::date,
      'dueDate',(now() AT TIME ZONE 'Europe/Istanbul')::date,'targetQuestions',12)); COMMIT;`);
};

const host='127.0.0.1';
const probe=createServer().listen(0,host);
await once(probe,'listening');
const {port}=probe.address();
await new Promise(resolve=>probe.close(resolve));
const password=randomBytes(32).toString('hex');
const root=mkdtempSync('/tmp/lgs100-');
const dir=root+'/data';
const localEnv={PATH:process.env.PATH,HOME:root,LC_ALL:'C'};
const tool=(name,args)=>execFileSync(name,args,{env:localEnv,stdio:'pipe'});
const ctl=(...args)=>tool('pg_ctl',['-D',dir,'-w',...args]);
const sessions=[];
let started=false;
try {
  writeFileSync(root+'/pw',password+'\n',{mode:0o600});
  tool('initdb',['-D',dir,'-U','postgres','--encoding=UTF8','--no-locale','--auth=scram-sha-256','--pwfile='+root+'/pw']);
  rmSync(root+'/pw');
  ctl('start','-l',root+'/test.log','-o',`-c listen_addresses=${host} -p ${port} -c unix_socket_directories='' -c timezone=Europe/Istanbul`);
  started=true;
  for(const name of ['teacher','reversal','observer','creator']){
    const db=new pg.Client({host,port,password,user:'postgres',database:'postgres',ssl:false,
      application_name:name,options:'-c statement_timeout=12000 -c idle_in_transaction_session_timeout=20000'});
    await db.connect();
    sessions.push(db);
    assert.equal(await value(db,"current_setting('data_directory')"),dir);
    assert.equal(await value(db,"inet_server_addr()='127.0.0.1'::inet AND current_setting('listen_addresses')='127.0.0.1'"),true);
  }
  const [teacher,reversal,observer]=sessions;
  assert.equal(new Set(sessions.map(s=>s.processID)).size,4);
  console.log('Local PostgreSQL',await value(observer,"current_setting('server_version')"));
  await fixture(observer);
  await races(teacher,reversal,observer,sessions[3]);
} finally {
  await Promise.allSettled(sessions.map(s=>s.end()));
  if(!started) {try{console.error(readFileSync(root+'/test.log','utf8').slice(-700));}catch{}}
  if(started) ctl('stop','-m','fast');
  rmSync(root,{recursive:true,force:true});
}

async function races(teacher,reversal,observer,creator){
  const task='task-portal-00000000-0000-4000-8000-000000000100';
  const approval = (yes=true) => `public.education_teacher_homework_approval('org','t','MIDDLE_SCHOOL','${task}','${yes?'PENDING':'VERIFIED'}',${yes})`;
  const down=homework('down');
  assert.match(down,/COMMIT;\s*$/);
  const hold=down.replace(/COMMIT;\s*$/,'');
  const state=async approved=>{
    const {rows}=await observer.query('SELECT status,verification_status,verification_note,is_completed,student_completed_at FROM tasks WHERE id=$1',[task]);
    assert.deepEqual(rows,[{status:approved?'COMPLETED':'PLANNED',verification_status:approved?'VERIFIED':'PENDING',
      verification_note:approved?'DIRECT_074:PLANNED':null,is_completed:approved,student_completed_at:null}]);
    const stats=await value(observer,progress+"->'progress'");
    for(const group of [stats.weekly,stats.overall]){
      assert.equal(group.total,1);
      assert.equal(group.approved,Number(approved));
    }
  };
  const block=async(client,holder)=>{
    for(let n=0;n<150;n++){
      if(await value(observer,`${holder.processID}=ANY(pg_blocking_pids(${client.processID}))`))return;
      await delay(20);
    }
    assert.fail('No observed lock wait');
  };
  const queued=client=>value(client,approval()).then(r=>r.verificationStatus,e=>e.code);
  const undo=async()=>{
    await teacher.query(runAsTeacher);
    await value(teacher,approval(false));
    await teacher.query('COMMIT');
    await state(false);
  };
  await state(false);
  await teacher.query(runAsTeacher);
  await value(teacher,approval());
  await assert.rejects(reversal.query(down),{code:'55P03'});
  await reversal.query('ROLLBACK');
  await state(false);
  await teacher.query('COMMIT');
  await assert.rejects(reversal.query(down),{code:'P7099'});
  await reversal.query('ROLLBACK');
  await state(true);
  console.log('PASS writer first: NOWAIT, committed marker and progress');
  await undo();

  // Two sessions submitting the same teacher's approval concurrently.
  await teacher.query(runAsTeacher);
  await value(teacher,approval());
  await reversal.query(runAsTeacher);
  const duplicate=queued(reversal);
  await block(reversal,teacher);
  await teacher.query('COMMIT');
  assert.equal(await duplicate,'PT409');
  await reversal.query('ROLLBACK');
  await state(true);
  console.log('PASS duplicate approval: second request rejected, one approved task');
  await undo();

  const prior = `public.education_teacher_homework_create('org','t','MIDDLE_SCHOOL',jsonb_build_object(
    'requestId','00000000-0000-4000-8000-000000000101','studentId','p','teacherId','tp','subjectId','math',
    'taskType','FREE_TASK','title','Prior','priorWork',true,
    'taskDate',(now() AT TIME ZONE 'Europe/Istanbul')::date,'dueDate',(now() AT TIME ZONE 'Europe/Istanbul')::date))`;
  const writes = () => observer.query(`SELECT
    (SELECT count(*) FROM tasks) tasks,(SELECT count(*) FROM audit_logs) logs,
    (SELECT count(*) FROM notifications) notifications`).then(r=>r.rows);
  for(const finish of ['ROLLBACK','COMMIT']){
    const before=await writes();
    await reversal.query(hold);
    assert.equal(await value(observer,`EXISTS(SELECT FROM pg_locks WHERE pid=${reversal.processID}
      AND relation='public.tasks'::regclass AND mode='ShareRowExclusiveLock' AND granted)`),true);
    await teacher.query(runAsTeacher);
    await creator.query(runAsTeacher);
    const pending=queued(teacher);
    const insertion=value(creator,prior).then(r=>r.id,e=>e.code);
    await block(teacher,reversal);
    await block(creator,reversal);
    await state(false);
    await reversal.query(finish);
    const [outcome,created]=await Promise.all([pending,insertion]);
    if(finish==='ROLLBACK'){
      assert.equal(outcome,'VERIFIED');
      assert.equal(created,'task-prior-00000000-0000-4000-8000-000000000101');
      // Discard the extra prior-work fixture so the next reversal has no protected decisions.
      await creator.query('ROLLBACK');
      await teacher.query('COMMIT');
      await state(true);
      await undo();
      console.log('PASS canceled reversal: both waiting requests can proceed');
    } else {
      assert.deepEqual([outcome,created],['PT409','PT409']);
      await teacher.query('ROLLBACK');
      await creator.query('ROLLBACK');
      await assert.rejects(value(creator,prior),{code:'PT409'});
      await state(false);
      assert.deepEqual(await writes(),before);
      console.log('PASS committed reversal: both rejected, prior retry blocked, progress and writes unchanged');
    }
  }
  await observer.query(homework('up'));
  await creator.query(runAsTeacher);
  assert.equal((await value(creator,prior)).replayed,false);
  await creator.query('COMMIT');
  assert.equal(await value(observer,progress+"#>>'{progress,overall,approved}'"),'1');
  console.log('PASS protected re-upgrade and prior work');
}
