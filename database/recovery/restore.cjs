'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {open}=require('./format.cjs');
const hash=(data,algorithm='sha256')=>createHash(algorithm).update(data).digest('hex');

const PDF_BUCKET='exam-result-pdfs';
class RecoveryError extends Error {}
function requireMatch(condition,code) {
  if(!condition) throw new RecoveryError(code);
}
const text=value=>typeof value==='string' && value.trim().length>0;
function index(rows,key) {
  requireMatch(Array.isArray(rows),'INVALID_LIST');
  const map=new Map();
  for(const row of rows) {
    const id=key(row);
    requireMatch(text(id),'INVALID_ID');
    requireMatch(!map.has(id),'DUPLICATE');
    map.set(id,row);
  }
  return map;
}

function examPath(row) {
  requireMatch(text(row.organization_id) && text(row.created_by) &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(row.id),'IMPORT_ID');
  const filename=row.id+'.pdf';
  if(row.education_level==='MIDDLE_SCHOOL') return filename;
  requireMatch(row.education_level==='HIGH_SCHOOL','LEVEL');
  return 'high-school/'+hash(row.organization_id+':'+row.created_by,'md5')+'/'+filename;
}

function checkResults(doc,imports) {
  const seen=new Set(), expected=new Set();
  const scope=(row,id)=>JSON.stringify([row.organization_id,row.education_level,id]);
  const students=index(doc['public.students'].rows,r=>scope(r,r.id));
  const users=index(doc['public.users'].rows,r=>JSON.stringify([r.organization_id,r.id]));
  for(const entry of imports.values()) {
    requireMatch(users.has(JSON.stringify([entry.organization_id,entry.created_by])),'IMPORT_OWNER');
  }
  const studentKey=row=>JSON.stringify([row.import_id,row.student_id]);
  function parent(row) {
    const entry=imports.get(row.import_id);
    requireMatch(entry && row.organization_id===entry.organization_id &&
      row.education_level===entry.education_level,'IMPORT_SCOPE');
  }
  for(const row of doc['public.exam_result_import_rows'].rows) {
    parent(row);
    seen.add(row.import_id);
    if(row.status==='NEEDS_REVIEW' || row.status==='EXCLUDED') continue;
    requireMatch(['APPROVED','AUTO_RECORDED'].includes(row.status) &&
      text(row.student_id) && !expected.has(studentKey(row)),'IMPORT_ROW');
    requireMatch(students.has(scope(row,row.student_id)),'STUDENT_SCOPE');
    expected.add(studentKey(row));
  }
  requireMatch(seen.size===imports.size,'MISSING_ROWS');
  for(const row of doc['public.student_exam_results'].rows) {
    parent(row);
    requireMatch(expected.delete(studentKey(row)),'UNEXPECTED_RESULT');
  }
  requireMatch(expected.size===0,'MISSING_RESULT');
}

function checkFiles(doc,storage,inventory) {
  return validateFiles(doc,storage,inventory,false);
}

// Expose only validated, unresolved rows to the offline comparison. No CLI export.
function unresolvedScope(doc,storage,inventory) {
  const scope=[];
  const summary=validateFiles(doc,storage,inventory,true,scope);
  return {summary,scope};
}

function validateFiles(doc,storage,inventory,legacy,scope) {
  const strict=inventory!==undefined;
  if(legacy) requireMatch(strict,'INVENTORY_REQUIRED');
  if(strict) requireMatch(inventory?.version===1,'INVENTORY_VERSION');
  const bucketPath=(bucket,name)=>{
    requireMatch(bucket===PDF_BUCKET,'UNSUPPORTED_BUCKET');
    return name;
  };
  if(storage.bucket!==undefined) bucketPath(storage.bucket,'');
  const objects=index(doc['storage.objects'].rows,o=>bucketPath(o.bucket_id,o.name));
  const files=index(storage.files,f=>bucketPath(f.bucket===undefined?storage.bucket:f.bucket,f.path));
  const imports=index(doc['public.exam_result_imports'].rows,r=>r.id);
  const paths=index([...imports.values()],r=>r.pdf_path);
  const sources=strict?index(inventory.files,f=>bucketPath(f.bucket,f.path)):null;
  const kinds=strict?index(inventory.imports,r=>r.id):null;
  if(strict) {
    requireMatch(kinds.size===imports.size,'IMPORT_COUNT');
    checkResults(doc,imports);
  } else {
    requireMatch(files.size>0,'EMPTY_WITHOUT_INVENTORY');
  }
  let excel=0,unlabelled=0,linked=0,excelHints=0,uncertain=0;
  const corrections=new Set();
  if(legacy) {
    for(const row of doc['public.exam_result_import_rows'].rows) {
      if(row.manual_correction?.source==='EXCEL') corrections.add(row.import_id);
    }
  }
  for(const row of imports.values()) {
    requireMatch(row.pdf_path===examPath(row),'IMPORT_PATH');
    const entry=kinds?.get(row.id);
    const kind=entry?.kind;
    if(legacy) {
      requireMatch(entry && entry.path===row.pdf_path,'INVENTORY_IMPORT');
      requireMatch(kind===row.source_kind && entry.sha===row.source_pdf_sha256,'SOURCE_CONFLICT');
      // Only explicit historical nulls qualify. Never infer a type or edit a row.
      if(kind===null && row.source_pdf_sha256===null) {
        unlabelled++;
        if(files.has(row.pdf_path)) linked++;
        else if(corrections.has(row.id)) excelHints++;
        else {
          uncertain++;
          scope?.push([row.organization_id,row.education_level,row.id]);
        }
        continue;
      }
      if(kind==='PDF') requireMatch(text(entry.sha) && entry.sha===sources.get(row.pdf_path)?.sha256,'PDF_SOURCE');
      if(kind==='EXCEL') requireMatch(entry.sha===null,'EXCEL_CONFLICT');
    }
    if(strict) requireMatch(kind==='PDF' || kind==='EXCEL','UNKNOWN_KIND');
    if(kind==='EXCEL') {
      requireMatch(!objects.has(row.pdf_path) && !files.has(row.pdf_path),'EXCEL_CONFLICT');
      excel++;
    } else if(!files.has(row.pdf_path)) {
      throw new RecoveryError(strict?'MISSING_PDF':'UNKNOWN_KIND');
    }
  }
  for(const key of objects.keys()) requireMatch(files.has(key),'MISSING_FILE');
  if(strict) for(const key of sources.keys()) requireMatch(files.has(key),'MISSING_SOURCE_FILE');
  let bytes=0;
  for(const [key,file] of files) {
    const object=objects.get(key);
    requireMatch(object,'EXTRA_FILE');
    requireMatch(paths.has(key),'ORPHAN_FILE');
    const encoded=file.content.replace(/\s/g,'');
    const data=Buffer.from(encoded,'base64');
    requireMatch(data.toString('base64')===encoded && data.length===Number(object.metadata.size),'FILE_SIZE_OR_ENCODING');
    requireMatch(data.subarray(0,5).equals(Buffer.from('%PDF-')) && data.subarray(-2048).includes('%%EOF'),'PDF_MARKERS');
    const sha=hash(data);
    requireMatch(sha===file.sha.toLowerCase(),'FILE_DIGEST');
    if(strict) {
      const source=sources.get(key);
      requireMatch(source && source.size===data.length && source.sha256===sha,'SOURCE_MISMATCH');
    }
    const tag=String(object.metadata.eTag).replace(/^"|"$/g,'').toLowerCase();
    if(!strict || /^[a-f0-9]{32}$/.test(tag)) requireMatch(hash(data,'md5')===tag,'ETAG');
    bytes+=data.length;
  }
  if(legacy) return {count:files.size,bytes,excel,strict:false,unlabelled,linked,excelHints,uncertain};
  return {count:files.size,bytes,excel,strict};
}

function exportFiles(files,save) {
  // Never interpret an object path as a local filename. Order matches storage.json.
  files.forEach((file,i)=>save(files.length===1?'document.pdf':'document-'+(i+1)+'.pdf',
    Buffer.from(file.content,'base64')));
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
  return ['tables:',tables.length,'rows:',count,'functions:',schema.functions.length,'policies:',schema.policies.length];
}

function readEncrypted(filename,key) {
  const clear=open(fs.readFileSync(filename),key);
  try { return JSON.parse(clear.toString('utf8')); } finally { clear.fill(0); }
}

// Successful row checks alone cannot certify the source inventory.
function reportRecovery(checked,summary,output=console) {
  if(!checked.strict) {
    if(checked.uncertain!==undefined) {
      output.warn('LIMITED: memory only. Source completeness not verified.',...summary,
        'PDF files:',checked.count,'bytes:',checked.bytes,'unlabelled:',checked.unlabelled,
        'linked files:',checked.linked,'Excel hints without file:',checked.excelHints,'unresolved:',checked.uncertain);
    } else {
      output.warn('LIMITED: package only. Source completeness not verified.',...summary,
        'PDF bytes:',checked.bytes,'SHA-256 and ETag','files:',checked.count);
    }
    return 2;
  }
  output.log('PASS',...summary);
  output.log('PASS inventory PDFs:',checked.count,'bytes:',checked.bytes,'Excel:',checked.excel);
  return 0;
}

async function main() {
  const [keyPath,...args]=process.argv.slice(2);
  const legacy=args[0]==='--legacy-isolated';
  if(legacy && (args.length!==2 || !args[1] || args[1].startsWith('--'))) throw Error('Usage');
  const directory=legacy?path.resolve(args[1]):__dirname;
  if(legacy) args.splice(0,2);
  let inventory;
  if(args[0]==='--inventory') {
    args.shift();
    if(!args[0]) throw Error('Usage');
    inventory=JSON.parse(fs.readFileSync(args.shift(),'utf8'));
  }
  const [option,dest]=args;
  if(!keyPath || (args.length && (args.length!==2 || option!=='--export' || !dest)))
    throw Error('Usage');
  const key=fs.readFileSync(keyPath);
  let records;
  try {
    records=readEncrypted(path.join(directory,'backup.t360'),key);
    if(legacy) {
      inventory=readEncrypted(path.join(directory,'inventory.t360'),key).inventory;
      assert.deepEqual(inventory,JSON.parse(records.inventory));
    }
  } finally { key.fill(0); }
  const storage=JSON.parse(records.storage);
  const checked=validateFiles(JSON.parse(records.data),storage,inventory,legacy);
  const {PGlite}=require('@electric-sql/pglite');
  const {pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto');
  const {uuid_ossp}=require('@electric-sql/pglite/contrib/uuid_ossp');
  const db=new PGlite('memory://',{extensions:{pgcrypto,uuid_ossp}});
  let summary;
  try { await db.waitReady; summary=await restore(db,records); } finally { await db.close(); }
  process.exitCode=reportRecovery(checked,summary);
  if(legacy) return;
  if(option==='--export') {
    fs.mkdirSync(dest,{mode:0o700});
    const save=(filename,data)=>fs.writeFileSync(path.join(dest,filename),data,{flag:'wx',mode:0o600});
    for(const part of ['data','schema','extra','acl2','cols2','storage'])save(part+'.json',records[part]);
    exportFiles(storage.files,save);
    console.log(checked.strict ? 'PASS plaintext export' : 'LIMITED: plaintext export');
  }
}
module.exports={checkFiles,exportFiles,unresolvedScope,reportRecovery};
if(require.main===module) main().catch(error=>{
  console.error(error instanceof RecoveryError ? 'Recovery failed: '+error.message :
    'Recovery failed. Check the key, package, inventory, runtime and output folder.');
  process.exitCode=1;
});
