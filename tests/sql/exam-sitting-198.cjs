// Local only. Run with tsx and @electric-sql/pglite on the module path.
require('tsx/cjs');
const {PGlite} = require('@electric-sql/pglite');
const {readFileSync} = require('node:fs');
const assert = require('node:assert/strict');
const {parseExamAnalyticsSnapshot,compareGroups,sittingBreakdown} = require('../../src/utils/schoolExamAnalytics.ts');
async function run() {
  const db = new PGlite('memory://');
  try {
    await db.exec(`
      create schema education_private;
      create type education_level as enum ('MIDDLE_SCHOOL','HIGH_SCHOOL');
      create function education_private.teacher_assignment_levels(text,text) returns education_level[]
        language sql as $$select enum_range(null::public.education_level)$$;
      create function education_private.portal_learning_students(text,text,education_level)
        returns table(id text) language sql as $$select unnest(array['s1','s2','s3'])$$;
      create table exam_result_imports(id text primary key, organization_id text, education_level education_level);
      insert into exam_result_imports values ('batch','o','MIDDLE_SCHOOL');
      create table student_exam_results(id text,organization_id text,student_id text,education_level education_level,
        import_id text, title text,exam_date date,created_at timestamp,subject_scores jsonb);
      create table education_private.yks_exam_results(id text,organization_id text,student_id text,education_level education_level,
        exam_type text,title text,exam_date date,created_at timestamp,scores jsonb);
      create table education_private.reported_exam_points(org text,level education_level,student_id text,result_id text,digest text,points jsonb);
    `);
    await db.exec(`
      create table users(organization_id text,id text,role text,is_active boolean);
      insert into users values('o','admin','ADMIN',true),('o','teacher','TEACHER',true);
      create function education_private.admin_school_levels(text,text) returns education_level[]
        language sql as $$select enum_range(null::public.education_level)$$;
      create function education_private.admin_school_students(text,public.education_level)
        returns table(id text,name text,class_id text,class_name text,grade_level int)
        language sql as $$values ('s1','One','a','Blue',8),('s2','Two','a','Blue',8),
          ('s3','Three','a','Blue',8),('s4','Four','b','Gold',8),('s5','Five','c','Red',7)$$;
      insert into student_exam_results
        select sid,'o',sid,'MIDDLE_SCHOOL','batch','Exam',date '2026-12-01',now(),
        jsonb_build_array(jsonb_build_object('subject_name','Matematik','correct',n,'incorrect',0,'question_count',20))
        from (values ('s1',12),('s2',0),('s4',9),('s5',15),('outsider',20)) f(sid,n);
    `);
    const source=readFileSync('docs/staging-migrations/teacher_portal_exam_results.sql','utf8');
    const limit=source.indexOf('CREATE OR REPLACE FUNCTION education_private.yks_section_limit(');
    assert.ok(limit>=0);
    await db.exec(source.slice(limit).match(/^[\s\S]*?\$\$[\s\S]*?\$\$\s*;/)[0]);
    const base=readFileSync('docs/staging-migrations/reported_exam_points.sql','utf8');
    const start=base.indexOf('CREATE OR REPLACE FUNCTION education_private.school_exam_analytics(');
    assert.ok(start>=0);
    await db.exec(base.slice(start).split('$function$').slice(0,2).join('$function$')+'$function$;');
    const sql=readFileSync('supabase/migrations/20261231130000_exam_grade_scope.sql','utf8');
    const query=async (actor,classId=null)=>{
      const filter={examType:'LGS',from:'2026-12-01',to:'2026-12-31',classId,privateOnly:false};
      const res=await db.query("select education_private.school_exam_analytics('o',$1,'MIDDLE_SCHOOL',$2) as data",[actor,JSON.stringify(filter)]);
      const data=parseExamAnalyticsSnapshot(res.rows[0].data,'MIDDLE_SCHOOL',filter);
      return {count:data.cohortCount,...sittingBreakdown(compareGroups(data.rows).groups[0].rows,data.classes)};
    };
    assert.equal((await query('admin')).missingGrade,true);
    await db.exec(sql);
    await db.exec(sql);
    const admin=await query('admin');
    assert.equal(admin.count,5);
    assert.deepEqual(admin.total,{participants:4,averageNet:9});
    assert.deepEqual(admin.grades,[{grade:7,participants:1,averageNet:15},{grade:8,participants:3,averageNet:7}]);
    assert.deepEqual(admin.ranking.map(r=>[r.rank,r.gradeRank,r.sectionRank]),[[1,1,1],[2,1,1],[3,2,1],[4,3,2]]);
    const teacher=await query('teacher');
    assert.equal(teacher.count,3);
    assert.deepEqual(teacher.total,{participants:2,averageNet:6});
    assert.deepEqual((await query('admin','a')).total,teacher.total);
    await assert.rejects(query('teacher','b'),e=>e.code==='42501');
    console.log('198 OK: admin, teacher, section filter, denied section, absent and zero');
  } finally {await db.close();}
}
run().catch(e=>{console.error(e.message,e.where);process.exitCode=1;});
