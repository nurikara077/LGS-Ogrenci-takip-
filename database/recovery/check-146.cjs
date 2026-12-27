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

test('146 encrypted package to strict restore in a new memory database',async()=>{
  const {doc,storage,inventory}=fixture();
  const db=new PGlite('memory://');
  const schema={tables:[],cols:[],enums:{},constraints:[],functions:[],views:[],indexes:[],triggers:[],policies:[]};
  try {
    for (const [t,table] of Object.entries(doc)) {
      schema.tables.push({t,rls:true});
      for (const [name,value] of Object.entries(table.rows[0])) {
        schema.cols.push({t,name,type:typeof value==='object'?'jsonb':'text',required:true});
      }
      const result=await db.query(`WITH sorted AS (
        SELECT jsonb_agg(v ORDER BY v::text COLLATE "C") AS j FROM jsonb_array_elements($1::jsonb) v
      ) SELECT j,encode(sha256(convert_to(j::text,'UTF8')),'hex') AS digest FROM sorted`,
      [JSON.stringify(table.rows)]);
      table.rows=result.rows[0].j;
      table.digest=result.rows[0].digest;
    }
  } finally { await db.close(); }
  const records={data:JSON.stringify(doc),storage:JSON.stringify(storage),schema:JSON.stringify(schema),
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
  } finally {
    key.fill(0);
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
