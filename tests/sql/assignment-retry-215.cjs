// Repository root, @electric-sql/pglite. Isolated fixtures for the assignment and package writers.
const {PGlite}=require('@electric-sql/pglite');
const {readFileSync}=require('node:fs');
const {randomUUID}=require('node:crypto');
const assert=require('node:assert/strict');

async function run(){
 const db=new PGlite('memory://');
 try{
  await db.exec(`
    create schema education_private;
    create type education_level as enum('MIDDLE_SCHOOL','HIGH_SCHOOL');
    create table students(id text,user_id text,organization_id text,class_id text,is_active boolean,education_level education_level);
    insert into students values ('a','u1','o','cl',true,'MIDDLE_SCHOOL'),('b','u2','o','cl',true,'MIDDLE_SCHOOL');
    create table users(id text,organization_id text,role text,is_active boolean);
    insert into users values ('u1','o','STUDENT',true),('u2','o','STUDENT',true);
    create table homework_write_requests(organization_id text,actor_id text,education_level education_level,operation text,
      request_key text,request_body jsonb,result jsonb,primary key(organization_id,actor_id,operation,request_key));
    create table resources(id text,organization_id text,education_level education_level,is_archived boolean,is_deleted boolean);
    insert into resources values('book','o','MIDDLE_SCHOOL',false,false);
    create table resource_topics(organization_id text,education_level education_level,resource_id text,id text,
      resource_unit_id text,start_page int,end_page int);
    create table resource_units(organization_id text,education_level education_level,resource_id text,id text,archived_at timestamp);
    create table student_class_memberships(organization_id text,class_id text,student_id text,id text,joined_at timestamp,left_at timestamp,verification_status text);
    create table class_task_assignment_requests(organization_id text,education_level education_level,idempotency_key text,request_hash text,response jsonb);
    create table class_task_assignment_batches(id uuid,organization_id text,education_level education_level,idempotency_key text,
      request_hash text,class_id text,teacher_id text,subject_id text,assigned_at timestamp,roster_snapshot jsonb,assignment_snapshot jsonb);
    create table tasks(id text primary key,organization_id text,education_level education_level,student_id text,teacher_id text,
      subject_id text,resource_id text,resource_topic_id text,title text,task_date date,due_date date,task_type text,target_question_count int,
      target_duration_minutes int,start_page int,end_page int,status text,assignment_kind text,class_assignment_batch_id uuid,
      is_completed boolean,verification_status text,is_deleted boolean);
    create table notifications(id text,organization_id text,user_id text,education_level education_level,related_student_id text,
      related_task_id text,type text,title text,message text);
    create table education_private.homework_packages(organization_id text,education_level education_level,id uuid primary key,
      actor_id text,title text,task_date date,due_date date,part_count int);
    create table education_private.homework_package_items(organization_id text,education_level education_level,package_id uuid,
      student_id text,task_id text,position int,label text);
    create function education_private.portal_assignment_recipients(text,text,education_level,jsonb)
      returns table(student_id text) language sql as $$ select id from public.students where is_active and education_level=$3
      and ($4->>'recipientType'='CLASS' or id=$4->>'recipientId') $$;
    create function education_private.teacher_assignment_levels(text,text) returns education_level[] language sql
      as $$ select array['MIDDLE_SCHOOL']::public.education_level[] $$;
    create function education_private.portal_assignment_books(text,text,education_level,jsonb)
      returns table(id text,start_page int,end_page int) language sql as $$ select 'book'::text,1,50 $$;
    create function education_private.portal_visible_homework(text,text,education_level)
      returns table(task_id text) language sql as $$ select id from public.tasks where education_level=$3 $$;
  `);
  const source=readFileSync('docs/staging-migrations/advanced_school_homework.sql','utf8');
  for(const fn of ['teacher_assignment_create','teacher_homework_package_create']){
   const i=source.indexOf('CREATE OR REPLACE FUNCTION education_private.'+fn+'(');
   assert.ok(i>=0);
   const end=fn==='teacher_assignment_create'?'$function$;':'END $$;';
   const j=source.indexOf(end,i);
   assert.ok(j>i);
   await db.exec(source.slice(i,j+end.length));
  }
  const target={recipientType:'CLASS',recipientId:'cl',teacherId:'t',subjectId:'math'};
  const base={target,studentIds:['a','b'],taskDate:'2027-01-01',dueDate:'2027-01-02',title:'Ödev'};
  const batch={...base,requestId:randomUUID(),taskType:'QUESTION_TARGET',testSelections:[],targetQuestions:15};
  const single={...base,requestId:randomUUID(),target:{...target,recipientType:'STUDENT',recipientId:'a'},
    studentIds:['a'],taskType:'PAGE_TARGET',resourceId:'book',startPage:1,endPage:5,testSelections:[]};
  const pack={...base,requestId:randomUUID(),parts:[{kind:'QUESTIONS',amount:10},{kind:'MINUTES',amount:20}]};
  const write=async data=>{
   const fn=data.parts?'teacher_homework_package_create':'teacher_assignment_create';
   return (await db.query("select education_private."+fn+"('o','teacher','MIDDLE_SCHOOL',$1::jsonb) result",[JSON.stringify(data)])).rows[0].result;
  };
  const counts=async()=> (await db.query(`select student_id,count(*)::int n from tasks group by student_id order by student_id`)).rows.map(r=>r.n);
  for(const [data,expected] of [[batch,[1,1]],[single,[2,1]],[pack,[4,3]]]){
   const first=await write(data);
   assert.equal(first.replayed,false);
   assert.deepEqual(await counts(),expected);
   assert.deepEqual(await write(data),{...first,replayed:true});
   await assert.rejects(write({...data,title:'changed'}),{code:'PT409'});
   assert.deepEqual(await counts(),expected);
   console.log(data.taskType||'package',expected);
  }
  await assert.rejects(write({...batch,requestId:randomUUID(),studentIds:['a']}),{code:'42501'});
  await assert.rejects(write({...pack,requestId:randomUUID(),title:'Invalid',parts:[pack.parts[0],{kind:'BAD'}]}),{code:'22023'});
  assert.deepEqual(await counts(),[4,3]);
  const result=await db.query(`select (select count(*)::int from notifications) notices,
    (select count(*)::int from education_private.homework_packages) packages,
    (select count(*)::int from education_private.homework_package_items) items`);
  assert.deepEqual(result.rows[0],{notices:7,packages:1,items:4});
  console.log(result.rows[0]);
 }finally{await db.close();}
}
run().catch(e=>{console.error(e.message,e.where);process.exitCode=1;});
