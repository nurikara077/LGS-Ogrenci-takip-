'use strict';
// Synthetic only. No real package, environment credentials or database URL needed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const {PGlite}=require('@electric-sql/pglite');
const {seal}=require('./format.cjs');
const {fixture}=require('./synthetic-fixture.cjs');
const {checkFiles}=require('./restore.cjs');

test('146 each missing kind prevents strict recovery, including when other kinds are known',()=>{
  const {doc,storage,inventory}=fixture(['PDF',...Array(13).fill('EXCEL')]);
  for (let i=4;i<14;i++) {
    const partial=structuredClone(inventory);
    delete partial.imports[i].kind;
    assert.throws(()=>checkFiles(doc,storage,partial),/UNKNOWN_KIND/);
  }
});

async function snapshot(doc,storage,legacy) {
  const db=new PGlite('memory://');
  const schema={tables:[],cols:[],enums:{},constraints:[],functions:[],views:[],indexes:[],triggers:[],policies:[]};
  try {
    for (const [t,table] of Object.entries(doc)) {
      schema.tables.push({t,rls:true});
      for (const name of Object.keys(table.rows[0])) {
        const sample=table.rows.find(r=>r[name]!=null)?.[name];
        schema.cols.push({t,name,type:typeof sample==='object'?'jsonb':'text',
          required:table.rows.every(r=>r[name]!=null)});
      }
      const result=await db.query(`WITH sorted AS (
        SELECT jsonb_agg(v ORDER BY v::text COLLATE "C") AS j FROM jsonb_array_elements($1::jsonb) v
      ) SELECT j,encode(sha256(convert_to(j::text,'UTF8')),'hex') AS digest FROM sorted`,
      [JSON.stringify(table.rows)]);
      table.rows=result.rows[0].j;
      table.digest=result.rows[0].digest;
    }
  } finally { await db.close(); }
  return {data:JSON.stringify(doc),storage:JSON.stringify(storage),schema:JSON.stringify(schema),inventory:JSON.stringify(legacy),
    extra:'[]',acl2:'[]',cols2:'[]'};
}

test('146 encrypted package in memory',async t=>{
  const {doc,storage,inventory}=fixture();
  const imports=doc['public.exam_result_imports'].rows;
  const legacy=structuredClone(inventory);
  for(const [i,row] of imports.entries()) {
    row.source_kind=null;
    row.source_pdf_sha256=null;
    Object.assign(legacy.imports[i],{kind:null,path:row.pdf_path,sha:null});
  }
  assert.throws(()=>checkFiles(doc,storage,legacy),/UNKNOWN_KIND/);
  const records=await snapshot(doc,storage,legacy);
  const dir=fs.mkdtempSync(path.join(__dirname,'.synthetic-146-'));
  const key=randomBytes(32);
  try {
    const isolated=path.join(dir,'isolated');
    fs.mkdirSync(isolated,{mode:0o700});
    for (const file of ['restore.cjs','format.cjs']) fs.copyFileSync(path.join(__dirname,file),path.join(isolated,file));
    const save=(file,bytes)=>fs.writeFileSync(path.join(dir,file),bytes,{mode:0o600,flag:'wx'});
    save('key',key);
    save('isolated/backup.t360',seal(Buffer.from(JSON.stringify(records)),key));
    const run=label=>spawnSync(process.execPath,['isolated/restore.cjs','key','--inventory',label],
      {cwd:dir,encoding:'utf8',timeout:60000,env:{PATH:process.env.PATH}});
    await t.test('strict restore rejects incomplete and accepts complete independent evidence',()=>{
      const partial=structuredClone(inventory);
      delete partial.imports[2].kind;
      save('unknown.json',JSON.stringify(partial));
      const rejected=run('unknown.json');
      assert.equal(rejected.status,1);
      assert.match(rejected.stderr,/UNKNOWN_KIND/);
      assert.doesNotMatch(rejected.stdout,/PASS tables/);
      save('known.json',JSON.stringify(inventory));
      const restored=run('known.json');
      assert.equal(restored.status,0,restored.error?.message||restored.stderr);
      assert.match(restored.stdout,/PASS tables: 6 rows: 15 /);
      assert.match(restored.stdout,/PASS inventory PDFs: 2 bytes: \d+ Excel: 1/);
    });

    const encrypted=value=>seal(Buffer.from(JSON.stringify(value)),key);
    const runLegacy=(...extra)=>spawnSync(process.execPath,
      ['isolated/restore.cjs','key','--legacy-isolated','isolated',...extra],
      {cwd:dir,encoding:'utf8',timeout:60000,env:{PATH:process.env.PATH}});
    const side=path.join(isolated,'inventory.t360');
    const backup=path.join(isolated,'backup.t360');
    const initial=fs.readFileSync(backup);
    await t.test('legacy requires a matching sealed inventory and cannot export or report full success',()=>{
      assert.equal(runLegacy().status,1); // missing encrypted inventory
      save('isolated/inventory.t360',encrypted({inventory:legacy}));
      const limited=runLegacy();
      assert.equal(limited.status,2,limited.stderr);
      assert.match(limited.stderr,/LIMITED: .*tables: 6 rows: 15 .*unlabelled: 3 linked files: 2 Excel hints without file: 0 unresolved: 1/);
      assert.equal(limited.stdout,'');
      assert.deepEqual(fs.readFileSync(backup),initial);
      assert.equal(runLegacy('--export','clear').status,1);
      assert.equal(fs.existsSync(path.join(dir,'clear')),false);
      fs.writeFileSync(side,encrypted({inventory}));
      assert.equal(runLegacy().status,1); // different inventory
    });

    async function reject(change,reason) {
      await t.test('legacy rejects '+reason.source,()=>{
        const d=structuredClone(doc),s=structuredClone(storage),i=structuredClone(legacy);
        change(d['public.exam_result_imports'].rows,s,i,d);
        fs.writeFileSync(side,encrypted({inventory:i}));
        fs.writeFileSync(backup,encrypted({...records,data:JSON.stringify(d),storage:JSON.stringify(s),inventory:JSON.stringify(i)}));
        const result=runLegacy();
        assert.equal(result.status,1);
        assert.match(result.stderr,reason);
        assert.doesNotMatch(result.stderr,/LIMITED/);
      });
    }
    await reject((r,s,i)=>{i.imports[0].id='other'},/INVENTORY_IMPORT/);
    await reject((r,s,i)=>{r[2].source_kind=i.imports[2].kind='OTHER'},/UNKNOWN_KIND/);
    await reject(r=>{r[2].source_kind='PDF'},/SOURCE_CONFLICT/);
    await reject((r,s,i)=>{r[2].source_kind=i.imports[2].kind='PDF'},/PDF_SOURCE/);
    await reject((r,s,i)=>{
      r[2].source_kind=i.imports[2].kind='PDF';
      r[2].source_pdf_sha256=i.imports[2].sha=i.files[0].sha256;
      i.files.push({...i.files[0],path:r[2].pdf_path});
    },/MISSING_PDF/);
    await reject((r,s,i)=>{r[0].source_kind=i.imports[0].kind='EXCEL'},/EXCEL_CONFLICT/);
    await reject((r,s)=>{s.files.pop()},/MISSING_FILE/);
    await reject((r,s)=>{s.files[0].sha='bad'},/FILE_DIGEST/);
    await reject((r,s,i)=>{i.files[0].sha256='bad'},/SOURCE_MISMATCH/);
    await reject((r,s,i,d)=>{d['public.student_exam_results'].rows.pop()},/MISSING_RESULT/);
  } finally {
    key.fill(0);
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('146 preserves ten unresolved imports together without establishing source completeness',async t=>{
  // The synthetic generator knows the original types. The historical copy does not.
  const {doc,storage,inventory}=fixture(['PDF',...Array(13).fill('EXCEL')]);
  const legacy=structuredClone(inventory);
  const imports=doc['public.exam_result_imports'].rows;
  const rows=doc['public.exam_result_import_rows'].rows;
  const results=doc['public.student_exam_results'].rows;
  for(const [i,row] of imports.entries()) {
    Object.assign(row,{source_kind:null,source_pdf_sha256:null});
    Object.assign(legacy.imports[i],{kind:null,path:row.pdf_path,sha:null});
  }
  for(let i=imports.length;i<230;i++) {
    const parent=imports[i%imports.length];
    const student_id='s'+i;
    const scope={organization_id:parent.organization_id,education_level:parent.education_level};
    doc['public.students'].rows.push({...scope,id:student_id});
    rows.push({...scope,student_id,import_id:parent.id,status:'AUTO_RECORDED'});
    results.push({...scope,student_id,import_id:parent.id});
  }
  rows.forEach((r,i)=>{r.manual_correction=i>=1 && i<=3?{source:'EXCEL'}:null;});
  results.forEach((r,i)=>{r.score=String(i%101);});
  const records=await snapshot(doc,storage,legacy);
  const dir=fs.mkdtempSync(path.join(__dirname,'.synthetic-146-'));
  const key=randomBytes(32);
  try {
    const put=(file,data)=>fs.writeFileSync(path.join(dir,file),data,{mode:0o600,flag:'wx'});
    const encrypt=value=>seal(Buffer.from(JSON.stringify(value)),key);
    for(const file of ['restore.cjs','format.cjs']) put(file,fs.readFileSync(path.join(__dirname,file)));
    const backup=encrypt(records),side=encrypt({inventory:legacy});
    put('key',key);
    put('backup.t360',backup);
    put('inventory.t360',side);
    const run=(...args)=>spawnSync(process.execPath,['restore.cjs','key',...args],
      {cwd:dir,encoding:'utf8',timeout:60000,env:{PATH:process.env.PATH}});
    const strict=(file,list)=>{
      put(file,JSON.stringify(list));
      return run('--inventory',file);
    };
    await t.test('pinned scope verifies identity independently of counts, without editing files',()=>{
      const {readScope,compare}=require('./scope-146.cjs');
      const digest=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
      const hashes=[digest(backup),digest(side)];
      const read=()=>readScope(dir,path.join(dir,'key'),hashes);
      const original=read();
      const known=imports.slice(4).map(r=>[r.organization_id,r.education_level,r.id]);
      assert.deepEqual(new Set(original.scope.map(r=>JSON.stringify(r))),new Set(known.map(r=>JSON.stringify(r))));
      const shuffled=read();
      shuffled.scope.reverse();
      compare(original,shuffled);
      for(const field of [0,1,2]) {
        const drift=structuredClone(original);
        drift.scope[0][field]='changed';
        assert.throws(()=>compare(original,drift),/CHECK_FAILED/);
      }
      const changed=structuredClone(original);
      changed.rows[2][0].score='999';
      assert.throws(()=>compare(original,changed),/CHECK_FAILED/);
      const second=path.join(dir,'second');
      fs.mkdirSync(second);
      const other=structuredClone(doc);
      const history=other['public.exam_result_import_rows'].rows;
      history.find(r=>r.import_id===legacy.imports[3].id && r.manual_correction).manual_correction=null;
      history.find(r=>r.import_id===legacy.imports[4].id).manual_correction={source:'EXCEL'};
      const replacement=encrypt({...records,data:JSON.stringify(other)});
      put('second/backup.t360',replacement);
      put('second/inventory.t360',side);
      const readSecond=pins=>readScope(second,path.join(dir,'key'),pins);
      assert.throws(()=>readSecond(hashes),/CHECK_FAILED/);
      const otherScope=readSecond([digest(replacement),hashes[1]]);
      assert.equal(otherScope.scope.length,10);
      assert.throws(()=>compare(original,otherScope),/CHECK_FAILED/);
      const mismatch=encrypt({inventory});
      fs.writeFileSync(path.join(second,'inventory.t360'),mismatch);
      assert.throws(()=>readSecond([digest(replacement),digest(mismatch)]),/CHECK_FAILED/);
    });
    await t.test('isolated mode checks all 706 rows but returns only LIMITED',()=>{
      const r=run('--legacy-isolated','.');
      assert.equal(r.status,2,r.stderr);
      assert.equal(r.stdout,'');
      assert.match(r.stderr,/LIMITED: .*tables: 6 rows: 706 .*unlabelled: 14 linked files: 1 Excel hints without file: 3 unresolved: 10/);
    });
    await t.test('strict mode stops even with four supported kinds',()=>{
      const partial=structuredClone(legacy);
      for(let i=0;i<4;i++) partial.imports[i].kind=inventory.imports[i].kind;
      const r=strict('partial.json',partial);
      assert.equal(r.status,1);
      assert.match(r.stderr,/UNKNOWN_KIND/);
      assert.equal(r.stdout,'');
    });
    await t.test('same package fails if a missing original PDF is independently documented',()=>{
      for(let i=4;i<14;i++) {
        const other=structuredClone(inventory);
        other.imports[i].kind='PDF';
        assert.throws(()=>checkFiles(doc,storage,other),/MISSING_PDF/);
      }
    });
    await t.test('positive control with all synthetic types supplied restores the same rows',()=>{
      const r=strict('known.json',inventory);
      assert.equal(r.status,0,r.stderr);
      assert.match(r.stdout,/PASS tables: 6 rows: 706 /);
      assert.match(r.stdout,/PASS inventory PDFs: 1 bytes: \d+ Excel: 13/);
    });
    assert.deepEqual(fs.readFileSync(path.join(dir,'backup.t360')),backup);
    assert.deepEqual(fs.readFileSync(path.join(dir,'inventory.t360')),side);
    await t.test('changed score with unchanged count and original digest is rejected',()=>{
      const changed=JSON.parse(records.data);
      const id=legacy.imports[4].id;
      changed['public.student_exam_results'].rows.find(r=>r.import_id===id).score='999';
      fs.writeFileSync(path.join(dir,'backup.t360'),encrypt({...records,data:JSON.stringify(changed)}));
      const r=run('--legacy-isolated','.');
      assert.equal(r.status,1);
      assert.doesNotMatch(r.stderr,/LIMITED/);
      assert.equal(r.stdout,'');
    });
  } finally {
    key.fill(0);
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
