// Offline integration test. Requires tsx and @electric-sql/pglite. No remote client.
require('tsx/cjs');
const assert = require('node:assert/strict');
const {readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {createHash, randomUUID} = require('node:crypto');
const {PGlite} = require('@electric-sql/pglite');
const {Workbook} = require('exceljs');
const {makePdf} = require('../../src/tests/yksPdfFixture.ts');
const {extractExamPdfPages} = require('../../api/_lib/examResultsPdf.ts');
const {yksFileSource, readYksWorkbook, readYksPdfPages, suggestYksHeader, suggestYksMapping,
  parseYksMappedRows, yksColumns} = require('../../src/utils/yksFileImport.ts');
const {parseYksCreate, parseYksCreateResult} = require('../../src/utils/teacherSchoolExams.ts');

async function setup(db) {
  const read = path => readFileSync(path,'utf8').replaceAll('\r','');
  const base = read('docs/staging-migrations/teacher_portal_exam_results.sql');
  const guard = read('supabase/migrations/20261221194014_guard_duplicate_exam_batches.sql');
  const source = read('supabase/migrations/20261224193317_record_exam_upload_source.sql');
  await db.exec(`
    create schema education_private;
    create role anon; create role authenticated; create role service_role;
    create type education_level as enum ('MIDDLE_SCHOOL','HIGH_SCHOOL');
    create table organizations(id text primary key);
    insert into organizations values('o');
    create table users(id text primary key,organization_id text,role text,is_active boolean,display_name text);
    insert into users values('a','o','ADMIN',true,'Admin'),('u1','o','STUDENT',true,'Ali Kaya'),('u2','o','STUDENT',true,'İpek Yılmaz');
    create table classes(id text,organization_id text,education_level education_level,is_active boolean,grade_level int);
    insert into classes values('c','o','HIGH_SCHOOL',true,11);
    create table students(id text,user_id text,student_number text,class_id text,organization_id text,
      education_level education_level,is_active boolean,primary key(organization_id,education_level,id));
    insert into students values('s1','u1','001','c','o','HIGH_SCHOOL',true),('s2','u2','002','c','o','HIGH_SCHOOL',true);
    create table audit_logs(organization_id text,user_id text,action text,entity_type text,entity_id text,payload jsonb);
    create function education_private.admin_yks_authorized(text,text) returns boolean
      language sql as $$select $1='o' and $2='a'$$;
  `);
  const tables = base.slice(base.indexOf('CREATE TABLE IF NOT EXISTS education_private.yks_exam_results'),
    base.indexOf('ALTER TABLE education_private.yks_exam_results'));
  await db.exec(tables);
  await db.exec(guard.slice(guard.indexOf('ALTER TABLE education_private.yks_import_receipts ADD COLUMN batch_digest')));
  // Apply only the receipt columns and INSERT projection from 107. No legacy writer in this fixture.
  const columns = source.match(/ALTER TABLE education_private\.yks_import_receipts\s+ADD COLUMN[\s\S]*?;/)[0];
  await db.exec(columns);
  for(const name of ['yks_section_limit','admin_yks_create']){
    const index = base.indexOf('CREATE OR REPLACE FUNCTION education_private.'+name+'(');
    assert.ok(index>=0);
    let sql = base.slice(index).match(/^[\s\S]*?\$\$[\s\S]*?\$\$\s*;/)[0];
    if(name==='admin_yks_create'){
      const patch = source.slice(source.indexOf('original := pg_get_functiondef(yks_fn)'));
      const anchor = patch.match(/replace\(original,'([^']+)'/)[1];
      assert.ok(sql.includes(anchor));
      sql = sql.replace(anchor,patch.split('$args$')[1]);
    }
    await db.exec(sql);
  }
}
async function run(){
  const pdf = makePdf();
  const book = new Workbook(), sheet = book.addWorksheet('Deneme');
  sheet.addRow(yksColumns('YDT').map(c=>c.label));
  sheet.addRow([1,'Ali Kaya',70,5]);
  sheet.getCell('A2').numFmt='000';
  sheet.addRow(['002','İpek Yılmaz',65,8]);
  const excel = new Uint8Array(await book.xlsx.writeBuffer());
  const students = [{id:'s1',studentNumber:'001',name:'Ali Kaya'},{id:'s2',studentNumber:'002',name:'İpek Yılmaz'}];
  const pdfSource = await yksFileSource('PDF',pdf.slice().buffer);
  const excelSource = await yksFileSource('XLSX',excel.slice().buffer);
  assert.deepEqual(pdfSource,{kind:'PDF',sha256:createHash('sha256').update(pdf).digest('hex')});
  assert.deepEqual(excelSource,{kind:'EXCEL'});
  const pdfSheet = readYksPdfPages(await extractExamPdfPages(pdf.slice()),'YDT');
  const [xls] = await readYksWorkbook(excel.slice().buffer);
  function preview(input, roster=students) {
    const h=suggestYksHeader(input,'YDT');
    return parseYksMappedRows(input,h,input.rows.length-1,suggestYksMapping(input.rows[h],'YDT'),'YDT',roster);
  }
  const pdfRows=preview(pdfSheet), excelRows=preview(xls);
  assert.equal(pdfRows.length,1);
  assert.deepEqual(pdfRows[0],excelRows[0]);
  assert.deepEqual(excelRows.map(r=>[r.studentId,r.expectedNumber]),[['s1','001'],['s2','002']]);
  assert.throws(()=>preview(xls,[students[0]]));
  assert.throws(()=>preview(xls,[...students,{...students[0],id:'s3'}]));
  assert.throws(()=>preview({...xls,rows:[...xls.rows,xls.rows[1]]}));
  const db=new PGlite('memory://');
  try {
    await setup(db);
    const request=(title,rows,fileSource)=>parseYksCreate({requestId:randomUUID(),examDate:'2026-12-01',examType:'YDT',title,rows,fileSource});
    const save=async input=>{
      const response=await db.query("select education_private.admin_yks_create('o','a',$1) as saved",[JSON.stringify(input)]);
      return parseYksCreateResult(response.rows[0].saved,input);
    };
    const counts=async()=> (await db.query(`select (select count(*)::int from education_private.yks_exam_results) as results,
      (select count(*)::int from education_private.yks_import_receipts) as receipts,
      (select count(*)::int from audit_logs) as audits`)).rows[0];
    const first=request('Deneme A',pdfRows,pdfSource);
    const second=request('Deneme B',excelRows,excelSource);
    assert.deepEqual(await counts(),{results:0,receipts:0,audits:0});
    assert.equal((await save(first)).replayed,false);
    assert.equal((await save(first)).replayed,true);
    await assert.rejects(save({...first,fileSource:excelSource}),e=>e.code==='PT409');
    await assert.rejects(save(request('Başka ad',excelRows.slice(0,1),excelSource)),e=>e.code==='23505');
    await db.exec("update students set is_active=false where id='s2'");
    await assert.rejects(save(second),e=>e.code==='42501');
    assert.deepEqual(await counts(),{results:1,receipts:1,audits:1});
    await db.exec("update students set is_active=true where id='s2'");
    assert.equal((await save(second)).createdCount,2);
    assert.equal((await save(second)).replayed,true);
    await assert.rejects(save({...second,requestId:randomUUID()}),e=>e.code==='23505');
    assert.deepEqual(await counts(),{results:3,receipts:2,audits:3});
    const receipts=await db.query('select client_source_kind,client_pdf_sha256 from education_private.yks_import_receipts order by client_source_kind');
    assert.deepEqual(receipts.rows,[{client_source_kind:'EXCEL',client_pdf_sha256:null},{client_source_kind:'PDF',client_pdf_sha256:pdfSource.sha256}]);
    const saved=await db.query('select student_id,scores from education_private.yks_exam_results order by title,student_id');
    assert.deepEqual(saved.rows,[...pdfRows,...excelRows].map(r=>({student_id:r.studentId,scores:r.scores})));
    console.log('OK: PDF + XLSX, identity, duplicate protection, rollback, 3 scores, 2 sources, 3 audits');
    if(process.argv[2]){
      writeFileSync(join(process.argv[2],'deneme-200.pdf'),pdf,{flag:'wx'});
      writeFileSync(join(process.argv[2],'deneme-200.xlsx'),excel,{flag:'wx'});
    }
  }finally{await db.close();}
}
run().catch(e=>{console.error(e.message,e.where,e.stack?.split('\n').slice(1,4));process.exitCode=1;});
