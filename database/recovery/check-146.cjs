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
  const db=new PGlite('memory://');
  const schema={tables:[],cols:[],enums:{},constraints:[],functions:[],views:[],indexes:[],triggers:[],policies:[]};
  try {
    for (const [t,table] of Object.entries(doc)) {
      schema.tables.push({t,rls:true});
      for (const [name,value] of Object.entries(table.rows[0])) {
        schema.cols.push({t,name,type:value!==null && typeof value==='object'?'jsonb':'text',required:value!==null});
      }
      const result=await db.query(`WITH sorted AS (
        SELECT jsonb_agg(v ORDER BY v::text COLLATE "C") AS j FROM jsonb_array_elements($1::jsonb) v
      ) SELECT j,encode(sha256(convert_to(j::text,'UTF8')),'hex') AS digest FROM sorted`,
      [JSON.stringify(table.rows)]);
      table.rows=result.rows[0].j;
      table.digest=result.rows[0].digest;
    }
  } finally { await db.close(); }
  const records={data:JSON.stringify(doc),storage:JSON.stringify(storage),schema:JSON.stringify(schema),inventory:JSON.stringify(legacy),
    extra:'[]',acl2:'[]',cols2:'[]'};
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
