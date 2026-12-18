import {describe,it,expect} from 'vitest';
import {buildResourceImport} from './adminResourceImport';
import {parseDelimitedRows} from './delimitedImport';
import {parseResourceMutation,type ResourceDetail} from './adminResourceManagement';
let i=0;const uuid=()=>('12345678-1234-4234-8234-'+String(++i).padStart(12,'0'));
const detail:ResourceDetail={educationLevel:'HIGH_SCHOOL',resourceId:'book',name:'Book',publisher:null,gradeLevel:9,subjectId:'math',totalPages:100,startPage:5,endPage:90,version:'a'.repeat(64),units:[],unitCount:0,topics:[{id:'topic',name:'Topic',unitId:null,startPage:10,endPage:20}],topicCount:1,tests:[],testCount:0,targets:[],targetCount:0,assignments:[],assignmentCount:0};
describe('bounded delimited imports',()=>{
 it('parses BOM, escaped quotes, CRLF and empty last cells',()=>{
  expect(parseDelimitedRows('\uFEFFNo;Ad;Kaynak\r\n01;"Bir; ""İki""";\r\n')).toEqual([['No','Ad','Kaynak'],['01','Bir; "İki"','']]);
  expect(parseDelimitedRows('1\t2\t\t')).toEqual([['1','2','','']]);
 });
 it('rejects malformed quotes and oversized row count',()=>{
  expect(()=>parseDelimitedRows('a;"bad')).toThrow();expect(()=>parseDelimitedRows('a;b\na;b',1)).toThrow();expect(()=>parseDelimitedRows('x'.repeat(262145))).toThrow();
 });
});
describe('resource import validation',()=>{
 const book={kind:'BOOK',level:'HIGH_SCHOOL',grade:9,subjectId:'math'} as const;
 it('builds a reviewed batch for one grade and subject',()=>{
  const result=buildResourceImport('Kitap;Yayınevi;Toplam;İlk;Son\nA;B;60;5;50\nC;;70;1;70',book,uuid);
  expect(result.rows).toHaveLength(2);expect(result.rows[0]).toMatchObject({operation:'CREATE_RESOURCE',gradeLevel:9,subjectId:'math',name:'A'});
  expect(parseResourceMutation(result)).toEqual(result);
 });
 it('rejects a cross-level grade, duplicate or malformed row',()=>{
  expect(()=>buildResourceImport('A;B;60;1;60',{...book,grade:8},uuid)).toThrow();
  expect(()=>buildResourceImport('A;B;60;1;60\na;b;60;1;60',book,uuid)).toThrow();
  expect(()=>buildResourceImport('A;B;60;1;61',book,uuid)).toThrow();
 });
 it('requires test evidence when publishing, valid page bounds, and no overwrite',()=>{
  const context={kind:'TEST',detail,topicId:'topic',publish:true} as const;
  expect(buildResourceImport('1;20;10;12;Printed p.10',context,uuid).rows[0]).toMatchObject({state:'PUBLISHED',testId:null,number:1});
  for(const text of ['1;20;10;12;','1;20;5;12;Source','1;20;10;21;Source','1;20;10;;Source','1;20;10;12;Source\n1;20;13;15;Source'])expect(()=>buildResourceImport(text,context,uuid)).toThrow();
  expect(buildResourceImport('1;20;;;', {...context,publish:false},uuid).rows[0]).toMatchObject({state:'DRAFT',startPage:null,endPage:null});
  expect(()=>buildResourceImport('1;20;;;Source',{...context,detail:{...detail,tests:[{id:uuid(),topicId:'topic',number:1,questions:20,startPage:null,endPage:null,state:'DRAFT',revision:1,evidence:null}]}},uuid)).toThrow();
 });
 it('rejects archived books and archived unit/topic selections',()=>{
  const unit=uuid();
  expect(()=>buildResourceImport('U1;Unit',{kind:'UNIT',detail:{...detail,archived:true}},uuid)).toThrow();
  const archivedUnit={...detail,units:[{id:unit,name:'Old',code:'U1',archived:true}],unitCount:1,topics:[{...detail.topics[0],unitId:unit}]};
  expect(()=>buildResourceImport('New;10;20',{kind:'TOPIC',detail:archivedUnit,unitId:unit},uuid)).toThrow();
  expect(()=>buildResourceImport('1;12;;;',{kind:'TEST',detail:archivedUnit,topicId:'topic'},uuid)).toThrow();
 });
 it('rejects mixed rows, existing test edits and duplicate request IDs at the API boundary',()=>{
  const r=buildResourceImport('1;20;;;', {kind:'TEST',detail,topicId:'topic'},uuid);
  expect(()=>parseResourceMutation({...r,rows:[{...r.rows[0],testId:uuid(),expectedRevision:1}]})).toThrow();
  expect(()=>parseResourceMutation({...r,rows:[r.rows[0],r.rows[0]]})).toThrow();
  expect(()=>parseResourceMutation({...r,rows:[r.rows[0],buildResourceImport('A;B;60;1;60',book,uuid).rows[0]]})).toThrow();
 });
});
