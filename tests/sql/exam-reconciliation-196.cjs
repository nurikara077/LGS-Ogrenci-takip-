// Local only. Run with tsx and @electric-sql/pglite on the module path.
require('tsx/cjs');
const {PGlite} = require('@electric-sql/pglite');
const {readFileSync} = require('node:fs');
const assert = require('node:assert/strict');
const {parseExamSnapshot,YKS_SECTIONS} = require('../../src/utils/teacherSchoolExams.ts');
const {reconcileExamResults} = require('../../src/utils/examReconciliation.ts');

async function run() {
  const db = new PGlite('memory://');
  try {
    await db.exec(`
      create schema education_private;
      create type education_level as enum ('MIDDLE_SCHOOL','HIGH_SCHOOL');
      create function education_private.teacher_assignment_levels(text,text) returns education_level[]
        language sql as $$select enum_range(null::public.education_level)$$;
      create function education_private.portal_learning_students(text,text,education_level)
        returns table(id text) language sql as $$select 's1'::text$$;
      create table exam_result_imports(id text, organization_id text, education_level education_level);
      insert into exam_result_imports values ('batch','o','MIDDLE_SCHOOL');
      create table student_exam_results(id text,organization_id text,student_id text,education_level education_level,
        import_id text, title text,exam_date date,created_at timestamp,subject_scores jsonb);
      create table education_private.yks_exam_results(id text,organization_id text,student_id text,education_level education_level,
        exam_type text,title text,exam_date date,created_at timestamp,scores jsonb);
      create table education_private.reported_exam_points(org text,level education_level,student_id text,result_id text,digest text,points jsonb);
    `);
    const source = readFileSync('docs/staging-migrations/teacher_portal_exam_results.sql','utf8');
    for (const name of ['yks_section_limit','teacher_exam_preview']) {
      const start = source.indexOf('CREATE OR REPLACE FUNCTION education_private.'+name+'(');
      assert.ok(start >= 0);
      let fn = source.slice(start).match(/^[\s\S]*?\$\$[\s\S]*?\$\$\s*;/)[0];
      if (name === 'teacher_exam_preview') {
        for(const file of ['20261227094000_lgs_individual_points','20261227100500_yks_individual_points']) {
          const sql = readFileSync('supabase/migrations/'+file+'.sql','utf8');
          const anchor = sql.split('$old$')[1];
          assert.ok(fn.includes(anchor));
          fn = fn.replace(anchor,sql.split('$new$')[1]);
        }
      }
      await db.exec(fn);
    }
    const subjects = ['Türkçe','İnkılap Tarihi','Din Kültürü','İngilizce','Matematik','Fen Bilimleri']
      .map((subjectName,i)=>({subjectName,subjectId:'m'+i,correct:i+2,incorrect:1}));
    const legacy = {organizationId:'o',studentId:'s1',results:[{id:'r',importId:'batch',title:'A',examDate:'2026-11-30',
      createdAt:'2026-11-30',subjects}]};
    for (const [id,org,sid,batch] of [['r','o','s1','batch'],['x','o','s2','batch'],['y','other','s1','batch'],['z','o','s1','unknown']]) {
      await db.query("insert into student_exam_results values($1,$2,$3,'MIDDLE_SCHOOL',$4,'A','2026-11-30',now(),$5)",
        [id,org,sid,batch,JSON.stringify(subjects.map(s=>({...s,subject_name:s.subjectName})))]);
    }
    for (const [type,sections] of Object.entries(YKS_SECTIONS)) {
      await db.query("insert into education_private.yks_exam_results values($1,'o','s1','HIGH_SCHOOL',$1,'A','2026-11-30',now(),$2)",
        [type,JSON.stringify(sections.map(s=>({section:s.key,correct:2,incorrect:1})))]);
    }
    const preview = "select education_private.teacher_exam_preview('o','a',$1,$2) as data";
    await assert.rejects(db.query(preview,['MIDDLE_SCHOOL','s2']),e=>e.code==='42501');
    for (const level of ['MIDDLE_SCHOOL','HIGH_SCHOOL']) {
      const {data} = (await db.query(preview,[level,'s1'])).rows[0];
      const report = reconcileExamResults(legacy,{organizationId:'o',...parseExamSnapshot(data,level,'s1')});
      if(level==='MIDDLE_SCHOOL') {
        assert.deepEqual(report.lgs.map(r=>r.status),['match']);
        assert.equal(report.lgs[0].subjects.length,6);
      } else {
        assert.deepEqual(report.yks.map(r=>r.session).sort(),['AYT','TYT','YDT']);
        assert.equal(report.yks.flatMap(r=>r.subjects).length,9);
      }
    }
    console.log('196 OK: 6 LGS, 9 YKS sections, scoped SQL preview');
  } finally {await db.close();}
}
run().catch(e=>{console.error(e.message,e.where);process.exitCode=1;});
