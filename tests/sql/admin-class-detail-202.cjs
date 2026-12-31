// Run from the project root with @electric-sql/pglite. In-memory fixtures only.
const {PGlite}=require('@electric-sql/pglite');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');

async function run(){
 const db=new PGlite('memory://');
 try{
  await db.exec(`
    create role anon; create role authenticated; create role lgs_education_runtime; create role service_role;
    create schema education_private;
    create type education_level as enum('MIDDLE_SCHOOL','HIGH_SCHOOL');
    create table users(id text,organization_id text,role text,display_name text,is_active boolean default true);
    create table user_education_level_access(organization_id text,user_id text,education_level education_level,revoked_at timestamp);
    create table classes(id text,grade_level int,name text,organization_id text default 'o',education_level education_level default 'MIDDLE_SCHOOL',is_active boolean default true);
    create table students(id text,user_id text,student_number text,class_id text,organization_id text default 'o',education_level education_level default 'MIDDLE_SCHOOL',is_active boolean default true);
    create table subjects(id text,name text,organization_id text default 'o',education_level education_level default 'MIDDLE_SCHOOL',is_active boolean default true);
    create table teachers(id text,user_id text,branch_subject_id text,organization_id text default 'o',education_level education_level default 'MIDDLE_SCHOOL',is_active boolean default true);
    create table teacher_class_relations(teacher_id text,class_id text,subject_id text,is_active boolean,organization_id text default 'o',education_level education_level default 'MIDDLE_SCHOOL');
    create table resources(id text,name text,subject_id text,is_archived boolean,is_deleted boolean,organization_id text default 'o',education_level education_level default 'MIDDLE_SCHOOL');
    create table class_resource_assignments(resource_id text,class_id text,is_active boolean,organization_id text default 'o',education_level education_level default 'MIDDLE_SCHOOL');
    insert into users values ('admin','o','ADMIN','Admin'),('u1','o','STUDENT','Ada'),('u2','o','STUDENT','Efe'),
      ('t','o','TEACHER','Can'),('dead','o','STUDENT','Disabled'),('x','other','STUDENT','Foreign');
    update users set is_active=false where id='dead';
    insert into user_education_level_access values('o','admin','MIDDLE_SCHOOL',null);
    insert into classes values('A',8,'8A'),('B',8,'8B'),('C',8,'8C');insert into classes values('X',8,'Foreign','other');insert into classes values('H',11,'11A','o','HIGH_SCHOOL');insert into classes values('D',8,'Inactive','o','MIDDLE_SCHOOL',false);
    insert into students values('one','u1','001','A'),('two','u2','002','B'),('inactive','dead','003','A'),('foreign','x','004','A');
    insert into subjects values('math','Matematik'),('sci','Fen');
    insert into teachers values('teacher','t','math');
    insert into teacher_class_relations values('teacher','A','math',true),('teacher','A','math',true),
      ('teacher','B','math',false),('teacher','B','sci',true);insert into teacher_class_relations values('teacher','C','math',true,'other');
    insert into resources values('r','Kitap','math',false,false),('old','Archive','math',true,false),('d','Deleted','math',false,true);insert into resources values('x','Foreign','math',false,false,'other');
    insert into class_resource_assignments values('r','A',true),('r','A',true),('old','B',true),('d','A',true),('x','B',true),('r','C',false);
  `);
  const base=readFileSync('docs/staging-migrations/admin_school_management.sql','utf8');
  for(const name of ['admin_school_levels','admin_school_classes','admin_school_students']){
   const start=base.indexOf('CREATE OR REPLACE FUNCTION education_private.'+name+'(');
   assert.ok(start>=0);
   await db.exec(base.slice(start).match(/^[\s\S]*?\$\$[\s\S]*?\$\$;/)[0]);
  }
  await db.exec(readFileSync('supabase/migrations/20261231140000_admin_class_detail.sql','utf8'));
  const query=async(id,actor='admin',level='MIDDLE_SCHOOL')=>
    (await db.query("select public.education_admin_school_class_detail('o',$1,$2,$3) as d",[actor,level,id])).rows[0].d;
  await db.exec('set role service_role');
  const a=await query('A');
  assert.deepEqual(a.students,[{id:'one',name:'Ada',number:'001'}]);
  assert.deepEqual(a.teachers,[{id:'teacher',name:'Can',subject:'Matematik'}]);
  assert.deepEqual(a.resources,[{id:'r',name:'Kitap',subject:'Matematik',archived:false}]);
  const b=await query('B');
  assert.deepEqual(b.teachers,[]);
  assert.deepEqual(b.students.map(s=>s.id),['two']);
  assert.deepEqual(b.resources.map(r=>[r.id,r.archived]),[['old',true]]);
  assert.deepEqual(await query('C'),{educationLevel:'MIDDLE_SCHOOL',classId:'C',students:[],teachers:[],resources:[]});
  for(const args of [['X'],['D'],['H','admin','HIGH_SCHOOL'],['A','t'],['A','admin','HIGH_SCHOOL']])
    await assert.rejects(query(...args),e=>e.code==='42501');
  await db.exec("reset role;update user_education_level_access set revoked_at=now();set role service_role");
  await assert.rejects(query('A'),e=>e.code==='42501');
  await db.exec("reset role;update user_education_level_access set revoked_at=null;set role authenticated");
  await assert.rejects(query('A'),e=>e.code==='42501');
  console.log('202 OK: A/B/C, active scoped lists, duplicates, revoked access and grants');
 }finally{await db.close();}
}
run().catch(e=>{console.error(e.message,e.where);process.exitCode=1});
