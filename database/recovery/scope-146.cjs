'use strict';
// Offline. Keep all identifiers in memory and never run SQL from a package.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {open}=require('./format.cjs');
const {unresolvedScope}=require('./restore.cjs');

function requireCheck(ok) {
  if(!ok) throw Error('CHECK_FAILED');
}

function pins(version) {
  requireCheck(version===146 || version===114);
  const report=fs.readFileSync(path.join(__dirname,'../../docs/yedek-'+version+'.md'),'utf8');
  const hashes=version===146
    ? ['backup','inventory'].map(name=>{
      const matches=report.split(/\r?\n/).filter(line=>line.startsWith('| '+name+'.t360 |'));
      requireCheck(matches.length===1);
      return matches[0].split('|')[2].trim();
    })
    : [...report.matchAll(/(?:Arşiv|Şifreli envanter) SHA-256 değeri `([a-f0-9]{64})`/gu)].map(m=>m[1]);
  requireCheck(hashes.length===2 && hashes[0]!==hashes[1] && hashes.every(h=>/^[a-f0-9]{64}$/.test(h)));
  return hashes;
}

function readScope(dir,keyFile,hashes) {
  const files=['backup.t360','inventory.t360'].map((name,i)=>{
    const bytes=fs.readFileSync(path.join(dir,name));
    requireCheck(createHash('sha256').update(bytes).digest('hex')===hashes[i]);
    return bytes;
  });
  const key=fs.readFileSync(keyFile);
  try {
    function decode(bytes) {
      const clear=open(bytes,key);
      try {return JSON.parse(clear.toString('utf8'));} finally {clear.fill(0);}
    }
    const records=decode(files[0]), {inventory}=decode(files[1]);
    requireCheck(isDeepStrictEqual(inventory,JSON.parse(records.inventory)));
    const doc=JSON.parse(records.data);
    const {summary,scope}=unresolvedScope(doc,JSON.parse(records.storage),inventory);
    requireCheck(doc['public.exam_result_imports'].rows.length===14 &&
      doc['public.exam_result_import_rows'].rows.length===230 &&
      doc['public.student_exam_results'].rows.length===230 &&
      summary.unlabelled===14 && summary.linked===1 && summary.count===1 &&
      summary.excelHints===3 && summary.uncertain===10 && scope.length===10);
    const tables=['public.exam_result_imports','public.exam_result_import_rows','public.student_exam_results'];
    return {scope,rows:tables.map(t=>doc[t].rows)};
  } finally {key.fill(0);}
}

function compare(a,b) {
  const keys=x=>new Set(x.scope.map(row=>JSON.stringify(row)));
  const left=keys(a),right=keys(b);
  requireCheck(left.size===10 && right.size===10 && isDeepStrictEqual(left,right));
  // Both snapshots store rows in canonical database order. Any drift requires review.
  requireCheck(isDeepStrictEqual(a.rows,b.rows));
}

if(require.main===module) {
  try {
    const args=process.argv.slice(2);
    requireCheck(args.length===2 || args.length===4);
    const current=readScope(args[0],args[1],pins(146));
    if(args.length===4) {
      compare(current,readScope(args[2],args[3],pins(114)));
      console.log('MATCH 146/114: 10/10. LIMITED');
    } else console.log('146: 10 unresolved. Historical comparison not run. LIMITED');
    process.exitCode=2;
  } catch {
    console.error('STOP: check local files, keys, inventory, scope and record consistency.');
    process.exitCode=1;
  }
}
module.exports={pins,readScope,compare};
