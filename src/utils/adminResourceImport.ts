import {optionalHeader,parseDelimitedRows} from './delimitedImport.js';
import {parseResourceMutation,type ImportRow,type ResourceMutation,type ResourceDetail} from './adminResourceManagement.js';
import {schoolLevelForGrade,type SchoolLevel} from './schoolLevelScope.js';
export type ImportContext=
 {kind:'BOOK';level:SchoolLevel;grade:number;subjectId:string}|
 {kind:'UNIT'|'TOPIC'|'TEST';detail:ResourceDetail;unitId?:string;topicId?:string;publish?:boolean};
export const RESOURCE_HEADERS={BOOK:['Kitap','Yayınevi','Toplam','İlk','Son'],UNIT:['Kod','Ünite'],TOPIC:['Konu','İlk','Son'],TEST:['Test','Soru','İlk','Son','Kaynak']};
const whole=(s:string)=>{if(!/^\d+$/.test(s))throw Error('Tam sayı gerekli.');return Number(s);};
export function buildResourceImport(text:string,context:ImportContext,uuid:()=>string):Extract<ResourceMutation,{operation:'IMPORT_RESOURCE_ROWS'}>{
 if(context.kind!=='BOOK'&&context.detail.archived)throw Error('Arşivdeki kaynağa kayıt eklenemez.');
 const header=RESOURCE_HEADERS[context.kind],cells=optionalHeader(parseDelimitedRows(text,101),header);
 if(!cells.length||cells.length>100)throw Error('1–100 veri satırı gerekli.');
 const rows=cells.map((r,i):ImportRow=>{
  try{
   if(r.length!==header.length)throw Error();
   const requestId=uuid(); if(context.kind==='BOOK'){
    if(schoolLevelForGrade(context.grade)!==context.level)throw Error();
    return parseResourceMutation({requestId,operation:'CREATE_RESOURCE',name:r[0],publisher:r[1]||null,gradeLevel:context.grade,subjectId:context.subjectId,totalPages:whole(r[2]),startPage:whole(r[3]),endPage:whole(r[4])}) as ImportRow;
   }
   const d=context.detail,base={requestId,resourceId:d.resourceId,expectedVersion:d.version};
   if(context.kind==='UNIT')return parseResourceMutation({...base,operation:'CREATE_RESOURCE_UNIT',code:r[0],name:r[1]}) as ImportRow;
   if(context.kind==='TOPIC'){
    const startPage=whole(r[1]),endPage=whole(r[2]);
    if(d.startPage===null||d.endPage===null||startPage<Math.max(1,d.startPage)||endPage>d.endPage||context.unitId&&!d.units.some(u=>u.id===context.unitId&&!u.archived))throw Error();
    return parseResourceMutation({...base,operation:'CREATE_RESOURCE_TOPIC',name:r[0],unitId:context.unitId||null,startPage,endPage}) as ImportRow;
   }
   const topic=d.topics.find(t=>t.id===context.topicId);if(!topic||topic.unitId&&d.units.some(u=>u.id===topic.unitId&&u.archived))throw Error();
   const number=whole(r[0]),startPage=r[2]?whole(r[2]):null,endPage=r[3]?whole(r[3]):null;
   if(d.tests.some(t=>t.topicId===topic.id&&t.number===number)||startPage!==null&&(d.startPage===null||startPage<Math.max(1,d.startPage,topic.startPage))||endPage!==null&&(d.endPage===null||endPage>Math.min(d.endPage,topic.endPage)))throw Error();
   return parseResourceMutation({...base,operation:'SAVE_RESOURCE_TEST',testId:null,expectedRevision:null,topicId:topic.id,number,questions:whole(r[1]),startPage,endPage,state:context.publish?'PUBLISHED':'DRAFT',evidence:r[4]||null}) as ImportRow;
  }catch{throw Error('Veri satırı '+(i+1)+': sütunları, sayıları, sayfa aralığını ve yinelenen kayıtları kontrol edin.');}
 });
 const key=(r:ImportRow)=>r.operation==='CREATE_RESOURCE'?JSON.stringify([r.name.toLowerCase(),r.publisher?.toLowerCase()??'']):r.operation==='CREATE_RESOURCE_UNIT'?r.code:r.operation==='CREATE_RESOURCE_TOPIC'?JSON.stringify([r.name.toLowerCase(),r.startPage,r.endPage]):String(r.number);
 if(new Set(rows.map(key)).size!==rows.length)throw Error('Dosyada yinelenen kayıt var.');
 return parseResourceMutation({requestId:uuid(),operation:'IMPORT_RESOURCE_ROWS',rows}) as Extract<ResourceMutation,{operation:'IMPORT_RESOURCE_ROWS'}>;
}
