'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {open,seal}=require('./format.cjs');
const key=randomBytes(32);
const value=randomBytes(2048);
const file=seal(value,key);
test('binary round trip',()=>assert.deepEqual(open(file,key),value));
test('wrong key',()=>assert.throws(()=>open(file,randomBytes(32))));
test('truncated package',()=>assert.throws(()=>open(file.subarray(0,-1),key)));
for(const [name,index] of [['header',0],['IV',19],['payload',100],['tag',file.length-1]]) {
  test('changed '+name,()=>{
    const copy=Buffer.from(file);
    copy[index]^=1;
    assert.throws(()=>open(copy,key));
  });
}

const {checkFiles,exportFiles}=require('./restore.cjs');
const digest=(data,algorithm='sha256')=>require('node:crypto').createHash(algorithm).update(data).digest('hex');
function fixture(kinds=['PDF','PDF','EXCEL']) {
  const bucket='exam-result-pdfs',storage={bucket,files:[]},inventory={version:1,files:[],imports:[]};
  const doc={};
  for(const t of ['storage.objects','public.exam_result_imports','public.exam_result_import_rows',
    'public.student_exam_results','public.users','public.students']) doc[t]={rows:[]};
  doc['public.users'].rows.push({organization_id:'org',id:'actor'});
  kinds.forEach((kind,i)=>{
    const id='00000000-0000-4000-8000-'+String(i).padStart(12,'0');
    const high=i===1,education_level=high?'HIGH_SCHOOL':'MIDDLE_SCHOOL';
    const path=(high?'high-school/'+digest('org:actor','md5')+'/':'')+id+'.pdf';
    const scope={organization_id:'org',education_level};
    doc['public.exam_result_imports'].rows.push({...scope,id,created_by:'actor',pdf_path:path});
    const student_id='s'+i,row={...scope,student_id,import_id:id};
    doc['public.students'].rows.push({...scope,id:student_id});
    doc['public.exam_result_import_rows'].rows.push({...row,status:'AUTO_RECORDED'});
    doc['public.student_exam_results'].rows.push({...row});
    inventory.imports.push({id,kind});
    if(kind==='EXCEL') return;
    const data=Buffer.from('%PDF-1.7\n%fixture '+i+'\n%%EOF');
    doc['storage.objects'].rows.push({bucket_id:bucket,name:path,metadata:{size:data.length,eTag:digest(data,'md5')}});
    storage.files.push({path,content:data.toString('base64'),sha:digest(data)});
    inventory.files.push({bucket,path,size:data.length,sha256:digest(data)});
  });
  return {doc,storage,inventory};
}
test('105 legacy and mixed inventory, safe export order',()=>{
  const old=fixture(['PDF']);
  assert.equal(checkFiles(old.doc,old.storage).strict,false);
  const {doc,storage,inventory}=fixture();
  inventory.files.reverse();
  const result=checkFiles(doc,storage,inventory);
  assert.equal(result.count,2);
  assert.equal(result.excel,1);
  const names=[];
  for(const list of [old.storage.files,storage.files]) {
    let i=0;
    exportFiles(list,(name,bytes)=>{
      names.push(name);
      assert.equal(digest(bytes),list[i++].sha);
    });
  }
  assert.deepEqual(names,['document.pdf','document-1.pdf','document-2.pdf']);
});
test('105 empty inventory and Excel only require evidence',()=>{
  for(const kinds of [[],['EXCEL']]) {
    const {doc,storage,inventory}=fixture(kinds);
    assert.throws(()=>checkFiles(doc,storage),/EMPTY_WITHOUT_INVENTORY/);
    assert.equal(checkFiles(doc,storage,inventory).excel,kinds.length);
  }
});
for(const [code,change] of [
  ['UNKNOWN_KIND',x=>delete x.inventory],
  ['UNKNOWN_KIND',x=>x.inventory.imports[2].kind='UNKNOWN'],
  ['MISSING_PDF',x=>x.storage.files.pop()],
  ['DUPLICATE',x=>x.storage.files.push(x.storage.files[0])],
  ['EXTRA_FILE',x=>x.doc['storage.objects'].rows.pop()],
  ['EXCEL_CONFLICT',x=>x.inventory.imports[0].kind='EXCEL'],
  ['SOURCE_MISMATCH',x=>x.inventory.files[1].sha256='0'.repeat(64)],
  ['MISSING_SOURCE_FILE',x=>x.inventory.files.push({bucket:x.storage.bucket,path:'missing.pdf'})],
  ['FILE_DIGEST',x=>x.storage.files[1].content=x.storage.files[0].content],
  ['UNSUPPORTED_BUCKET',x=>x.storage.bucket='other'],
  ['IMPORT_PATH',x=>x.doc['public.exam_result_imports'].rows[1].pdf_path='other.pdf'],
  ['IMPORT_SCOPE',x=>x.doc['public.exam_result_import_rows'].rows[1].organization_id='other'],
  ['IMPORT_OWNER',x=>x.doc['public.users'].rows=[]],
  ['STUDENT_SCOPE',x=>x.doc['public.students'].rows[0].education_level='HIGH_SCHOOL'],
  ['MISSING_RESULT',x=>x.doc['public.student_exam_results'].rows.pop()],
  ['UNEXPECTED_RESULT',x=>x.doc['public.student_exam_results'].rows[0].import_id=x.inventory.imports[2].id]
]) test('105 reject '+code+' '+change.toString().split('=>')[1].split('=')[0],()=>{
  const x=fixture();
  change(x);
  assert.throws(()=>checkFiles(x.doc,x.storage,x.inventory),new RegExp(code));
});
