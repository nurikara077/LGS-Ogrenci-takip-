'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture}=require('./synthetic-fixture.cjs');
const {checkFiles,unresolvedScope,reportRecovery}=require('./restore.cjs');

function sample(){
  const {doc,storage,inventory}=fixture(['PDF',...Array(13).fill('EXCEL')]);
  const legacy=structuredClone(inventory);
  const imports=doc['public.exam_result_imports'].rows;
  const rows=doc['public.exam_result_import_rows'].rows;
  imports.forEach((row,i)=>{
    Object.assign(row,{source_kind:null,source_pdf_sha256:null});
    Object.assign(legacy.imports[i],{kind:null,path:row.pdf_path,sha:null});
    if(i>=1 && i<=3) rows[i].manual_correction={source:'EXCEL'};
  });
  return {doc,storage,inventory,legacy,imports};
}

function verdict(checked,expected){
  const messages=[];
  const record=(...args)=>messages.push(args.join(' '));
  assert.equal(reportRecovery(checked,[],{log:record,warn:record}),expected);
  const result=messages.join('\n');
  if(expected===2){
    assert.match(result,/^LIMITED:/);
    assert.doesNotMatch(result,/PASS/);
  }else assert.match(result,/^PASS/);
}

test('231 historical scope is exactly the ten unresolved entries and stays limited',()=>{
  const {doc,storage,legacy,imports}=sample();
  const before=structuredClone(doc);
  const {scope,summary}=unresolvedScope(doc,storage,legacy);
  assert.deepEqual(scope,imports.slice(4).map(r=>[r.organization_id,r.education_level,r.id]));
  assert.deepEqual([summary.unlabelled,summary.linked,summary.excelHints,summary.uncertain],[14,1,3,10]);
  verdict(summary,2);
  assert.deepEqual(doc,before);
  assert.throws(()=>checkFiles(doc,storage,legacy),/UNKNOWN_KIND/);
});
test('231 any single missing type prevents strict success',()=>{
  const {doc,storage,inventory}=sample();
  for(let i=4;i<14;i++){
    const partial=structuredClone(inventory);
    partial.imports[i].kind=null;
    assert.throws(()=>checkFiles(doc,storage,partial),/UNKNOWN_KIND/);
  }
});
test('231 valid PDF without inventory stays limited',()=>{
  const {doc,storage}=fixture(['PDF']);
  verdict(checkFiles(doc,storage),2);
});
test('231 documented missing PDF stops both modes',()=>{
  const {doc,storage,inventory,legacy}=sample();
  storage.files.length=0;
  assert.throws(()=>checkFiles(doc,storage,inventory),/MISSING_PDF/);
  assert.throws(()=>unresolvedScope(doc,storage,legacy),/MISSING_FILE/);
});
test('231 complete independent synthetic evidence permits strict success',()=>{
  const {doc,storage,inventory}=sample();
  verdict(checkFiles(doc,storage,inventory),0);
});
