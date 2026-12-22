'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {open}=require('./format.cjs');
const hash=(data,algorithm='sha256')=>createHash(algorithm).update(data).digest('hex');

function checkPDF(doc,storage) {
  const objects=doc['storage.objects'].rows;
  assert.equal(objects.length,1);
  assert.equal(storage.files.length,1);
  const [object]=objects, [file]=storage.files;
  assert.equal(object.bucket_id,storage.bucket);
  assert.equal(file.path,object.name);
  assert.ok(doc['public.exam_result_imports'].rows.some(row=>row.pdf_path===file.path));
  const data=Buffer.from(file.content,'base64');
  assert.equal(data.length,Number(object.metadata.size));
  assert.equal(data.subarray(0,5).toString(),'%PDF-');
  assert.ok(data.subarray(-2048).includes('%%EOF'));
  assert.equal(hash(data,'md5'),String(object.metadata.eTag).replaceAll('"','').toLowerCase());
  assert.equal(hash(data),file.sha.toLowerCase());
  return data;
}

const ident=s=>'"'+s.replaceAll('"','""')+'"';
const name=t=>t.split('.').map(ident).join('.');

async function restore(db,records) {
  const exec=sql=>db.exec(sql);
  const schema=JSON.parse(records.schema);
  schema.constraints.push(...JSON.parse(records.extra));
  await exec(`
    CREATE SCHEMA education_private; CREATE SCHEMA storage;
    CREATE SCHEMA supabase_migrations; CREATE SCHEMA extensions; CREATE SCHEMA auth;
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE ROLE supabase_admin; CREATE ROLE supabase_storage_admin; CREATE ROLE authenticator;
    CREATE ROLE lgs_education_runtime NOLOGIN NOINHERIT NOBYPASSRLS;
    CREATE EXTENSION pgcrypto SCHEMA extensions;
    CREATE EXTENSION "uuid-ossp" SCHEMA extensions;
    SET timezone='UTC'; SET datestyle='ISO, MDY'; SET check_function_bodies=off;
    CREATE TEMP TABLE snapshot(doc jsonb);`);
  for(const [t,values] of Object.entries(schema.enums)) {
    const labels=values.map(v=>"'"+v.replaceAll("'","''")+"'").join(',');
    await exec('CREATE TYPE '+name(t)+' AS ENUM ('+labels+')');
  }
  await db.query('INSERT INTO snapshot VALUES ($1::jsonb)',[records.data]);
  const tables=Object.keys(JSON.parse(records.data));
  assert.deepEqual([...tables].sort(),schema.tables.map(t=>t.t).sort());
  for(const t of tables) {
    const cols=schema.cols.filter(c=>c.t===t);
    assert.ok(cols.length && !cols.some(c=>c.identity));
    const definitions=cols.map(c=>ident(c.name)+' '+c.type+
      (c.generated?' GENERATED ALWAYS AS ('+c.expr+') STORED':'')+(c.required?' NOT NULL':''));
    await exec('CREATE TABLE '+name(t)+' ('+definitions.join(',')+')');
    const fields=cols.filter(c=>!c.generated).map(c=>ident(c.name));
    await db.query(`INSERT INTO ${name(t)} (${fields.join(',')})
      SELECT ${fields.map(f=>'r.'+f).join(',')} FROM snapshot,
      LATERAL jsonb_populate_recordset(NULL::${name(t)},doc->$1::text->'rows') r`,[t]);
  }

  for(const f of schema.functions) await exec(f.def);
  for(const c of schema.cols.filter(c=>c.expr&&!c.generated))
    await exec('ALTER TABLE '+name(c.t)+' ALTER COLUMN '+ident(c.name)+' SET DEFAULT '+c.expr);
  for(const v of schema.views) await exec('CREATE VIEW '+name(v.t)+' AS '+v.def);
  for(const kind of ['p','u','c','x','f']) {
    for(const c of schema.constraints.filter(c=>c.type===kind))
      await exec('ALTER TABLE '+name(c.t)+' ADD CONSTRAINT '+ident(c.name)+' '+c.def);
    if(kind==='u') for(const sql of schema.indexes) await exec(sql);
  }
  for(const sql of schema.triggers) await exec(sql);
  for(const t of schema.tables) if(t.rls) await exec('ALTER TABLE '+name(t.t)+' ENABLE ROW LEVEL SECURITY');
  const role=r=>r==='public'?'PUBLIC':ident(r);
  for(const p of schema.policies) {
    const roles=Array.isArray(p.roles)?p.roles:p.roles.slice(1,-1).split(',');
    await exec(`CREATE POLICY ${ident(p.policyname)} ON ${name(p.schemaname+'.'+p.tablename)}
      AS ${p.permissive} FOR ${p.cmd} TO ${roles.map(role).join(',')}`+
      (p.qual?' USING ('+p.qual+')':'')+(p.with_check?' WITH CHECK ('+p.with_check+')':''));
  }
  for(const f of schema.functions) {
    await exec('ALTER FUNCTION '+f.id+' OWNER TO '+ident(f.owner));
    await exec('REVOKE ALL ON FUNCTION '+f.id+' FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime');
  }
  await exec('REVOKE ALL ON SCHEMA public FROM PUBLIC');
  const roles=new Set(['postgres','public']);
  for(const a of JSON.parse(records.acl2)) {
    if(['pg_database_owner','postgres'].includes(a.grantee)) continue;
    if(!roles.has(a.grantee)) {
      if(!(await db.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[a.grantee])).rows.length)
        await exec('CREATE ROLE '+ident(a.grantee)+' NOLOGIN');
      roles.add(a.grantee);
    }
    await exec(`GRANT ${a.priv} ON ${a.kind} ${a.object} TO ${role(a.grantee)}`+
      (a.grantable?' WITH GRANT OPTION':''));
  }
  for(const a of JSON.parse(records.cols2)) if(a.who!=='postgres')
    await exec(`GRANT ${a.priv} (${ident(a.col)}) ON TABLE ${name(a.t)} TO ${role(a.who)}`+
      (a.grantable?' WITH GRANT OPTION':''));
  const mismatches=await db.query(`SELECT count(*)::int AS n FROM jsonb_to_recordset($1::jsonb) AS f(id text,hash text)
    WHERE (SELECT md5(replace(prosrc,chr(13),'')) FROM pg_proc WHERE oid=f.id::regprocedure) IS DISTINCT FROM f.hash`,
    [JSON.stringify(schema.functions.map(({id,hash})=>({id,hash})))]);
  assert.equal(mismatches.rows[0].n,0);
  let count=0;
  for(const t of tables) {
    const result=await db.query(`WITH restored AS (
      SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text COLLATE "C"),'[]'::jsonb) j FROM ${name(t)} r)
      SELECT jsonb_array_length(j) n, j=doc->$1::text->'rows' same,
        encode(sha256(convert_to(j::text,'UTF8')),'hex')=doc->$1::text->>'digest' verified
      FROM restored,snapshot`,[t]);
    const row=result.rows[0];
    assert.ok(row.same && row.verified);
    count+=row.n;
  }
  console.log('PASS tables:',tables.length,'rows:',count,'functions:',schema.functions.length,'policies:',schema.policies.length);
}

async function main() {
  const [keyPath,option,dest,...extra]=process.argv.slice(2);
  if(!keyPath || extra.length || (option && (option!=='--export' || !dest)))
    throw Error('Usage');
  const key=fs.readFileSync(keyPath);
  const file=fs.readFileSync(path.join(__dirname,'backup.t360'));
  let clear;
  try { clear=open(file,key); } finally { key.fill(0); }
  const records=JSON.parse(clear.toString('utf8'));
  clear.fill(0);
  const pdf=checkPDF(JSON.parse(records.data),JSON.parse(records.storage));
  const {PGlite}=require('@electric-sql/pglite');
  const {pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto');
  const {uuid_ossp}=require('@electric-sql/pglite/contrib/uuid_ossp');
  const db=new PGlite('memory://',{extensions:{pgcrypto,uuid_ossp}});
  try { await db.waitReady; await restore(db,records); } finally { await db.close(); }
  console.log('PASS PDF bytes:',pdf.length,'SHA-256 and ETag');
  if(option==='--export') {
    fs.mkdirSync(dest,{mode:0o700});
    const save=(filename,data)=>fs.writeFileSync(path.join(dest,filename),data,{flag:'wx',mode:0o600});
    for(const part of ['data','schema','extra','acl2','cols2','storage'])save(part+'.json',records[part]);
    save('document.pdf',pdf);
    console.log('PASS plaintext export');
  }
}
main().catch(()=>{console.error('Recovery failed. Check the key, package, runtime and output folder.');process.exitCode=1;});
