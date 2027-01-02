import {DatabaseSync} from 'node:sqlite';
import {randomUUID,createHash} from 'node:crypto';
import {Workbook} from 'exceljs';
import {vi,expect,test} from 'vitest';
import {extractExamPdfPages} from '../../api/_lib/examResultsPdf';
import * as repo from '../../api/_lib/examResultsRepository';
import {parseOkulistikExcelWithMapping} from '../utils/okulistikExcelParser';

const actor={id:randomUUID(),organizationId:randomUUID(),role:'INSTITUTE_ADMIN'};
const common={organization_id:actor.organizationId,is_active:true,education_level:'MIDDLE_SCHOOL'};
const student={...common,id:randomUUID(),user_id:randomUUID(),student_number:'101',class_id:randomUUID()};
const names=['Türkçe','Sosyal Bilgiler','Din Kültürü','İngilizce','Matematik','Fen Bilimleri'];
const keys=['turkish','social','religion','english','math','science'];
const directory:Record<string,any[]>={
 students:[student],users:[{...common,id:student.user_id,display_name:'Ali Kaya'}],
 subjects:names.map((name,i)=>({...common,id:randomUUID(),name,code:['TUR','SOS','DIN','ING','MAT','FEN'][i]})),
 exam_result_import_rows:[],exam_result_preview_token_uses:[]
};
let db:DatabaseSync;
let pdf:Uint8Array;
function read(){
 return db.prepare('SELECT payload FROM results').all().map(row=>JSON.parse(String(row.payload)));
}
function from(table:string){
 let data=table==='student_exam_results'?read():directory[table];
 if(!data)throw Error(table);
 return {
  select(){return this},order(){return this},
  eq(k:string,v:any){data=data.filter(row=>row[k]===v);return this},
  in(k:string,v:string[]){data=data.filter(row=>v.includes(row[k]));return this},
  range(a:number,b:number){return {data:data.slice(a,b+1)}},
  limit(n:number){return {data:data.slice(0,n)}},
  maybeSingle(){return {data:data[0]}},
  then(resolve:any){resolve({data})}
 };
}
vi.mock('../../api/_lib/supabaseActor',()=>({requireSupabaseActor:async()=>actor,requireSupabaseAdminActor:async()=>actor}));
vi.mock('../../api/_lib/supabase',()=>({productionSchoolPortalEnabled:()=>false,getSupabaseServerClient:()=>({from,storage:{from:()=>({
 download:async()=>({data:new Blob([Uint8Array.from(pdf)])}),remove:async()=>({error:null})
})}})}));
vi.mock('../../api/_lib/assessmentRpc',()=>({assessmentRpc:async(_:string,name:string,p:any)=>{
 expect(name).toBe('create_exam_result_import_once');
 expect(p.p_rows).toHaveLength(1);
 const row=p.p_rows[0];
 expect(row.student_id).toBe(student.id);
 expect(row.manually_corrected).toBe(true);
 expect(row.manual_correction.correctionReason).toBe('Sentetik matematik düzeltmesi');
 const payload={...row,id:randomUUID(),import_id:p.p_import_id,organization_id:p.p_organization_id,
  education_level:'MIDDLE_SCHOOL',title:p.p_title,exam_date:p.p_exam_date,created_at:new Date().toISOString()};
 const saved=db.prepare('INSERT INTO results VALUES (?,?,?) ON CONFLICT(org,digest) DO NOTHING')
  .run(p.p_organization_id,p.p_pdf_sha256,JSON.stringify(payload));
 if(!saved.changes)return {error:{code:'23505'}};
 return {data:{importId:p.p_import_id,matchedCount:Number(Boolean(row.student_id)),pendingCount:Number(!row.student_id)}};
}}));

function makePdf():Uint8Array{
 const stream='BT /F1 10 Tf 10 700 Td (Ogrenci No Ad Soyad Matematik D Y) Tj 0 -30 Td (101 Ali Kaya 5 1) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 let pdf='%PDF-1.4\n';const offsets=[0];objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
 const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n';for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,'0')+' 00000 n \n';pdf+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new TextEncoder().encode(pdf);
}

async function excelRows(){
 const book=new Workbook(),sheet=book.addWorksheet('LGS');
 sheet.addRow(['No','Ad Soyad',...names.flatMap(n=>[n+' D',n+' Y'])]);
 sheet.addRow(['101','Ali Kaya',...names.flatMap(()=>[5,1])]);
 const bytes=await book.xlsx.writeBuffer();
 return (await parseOkulistikExcelWithMapping(new Uint8Array(bytes).buffer,{
  sheetName:'LGS',headerRow:1,headerHeight:1,studentNumberColumn:1,studentNameColumn:2,
  subjects:Object.fromEntries(keys.map((k,i)=>[k,{correct:3+i*2,incorrect:4+i*2,detectedQuestionCount:[20,10,10,10,20,20][i]}])) as any
 })).rows;
}
function totals(scores:any){
 return Object.values(scores).reduce<number[]>((a,s:any)=>[a[0]+s.correct,a[1]+s.incorrect],[0,0]);
}
test.each(['PDF','EXCEL'])('229 %s import, correction, independent read and duplicate',async kind=>{
 db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE results(org TEXT NOT NULL,digest TEXT NOT NULL,payload TEXT NOT NULL,UNIQUE(org,digest))');
 vi.stubEnv('AUTH_SESSION_SECRET',randomUUID()+randomUUID());
 try{
  const isPdf=kind==='PDF',meta={title:'LGS '+kind,examDate:'2026-12-20'};
  pdf=makePdf();
  const pdfSha256=createHash('sha256').update(pdf).digest('hex');
  const pages=isPdf?await extractExamPdfPages(pdf.slice()):[];
  const raw=isPdf?[]:await excelRows();
  const expected=isPdf?[6,1]:[31,6];
  async function prepare(){
   const importId=randomUUID();
   const preview=isPdf?await repo.previewExamResultPdf(actor.id,{...meta,importId,pages,pdfSha256})
    :await repo.previewExamResultExcel(actor.id,{...meta,rows:raw});
   expect(preview).toMatchObject({matchedCount:1,pendingCount:0});
   const rows:any[]=structuredClone(preview.rows);
   expect(totals(rows[0].subjects)).toEqual(isPdf?[5,1]:[30,6]);
   const math=isPdf?rows[0].subjects[0]:rows[0].subjects.math;
   math.correct=6;
   math.questionCount=20;
   rows[0].correctionReason='Sentetik matematik düzeltmesi';
   const input={...meta,previewToken:preview.previewToken,rows,originalRows:isPdf?preview.rows:raw};
   const fixed=isPdf?await repo.revalidateExamResultPdfPreview(actor.id,{...input,importId,pdfSha256})
    :await repo.revalidateExamResultExcelPreview(actor.id,input);
   expect(totals(fixed.rows[0].subjects)).toEqual(expected);
   const save={...meta,previewToken:fixed.previewToken,rows:fixed.rows};
   return ()=>isPdf?repo.processExamResultPdf(actor.id,{...save,importId,pdfSha256}):repo.processExamResultExcel(actor.id,save);
  }
  const save=await prepare();
  expect(read()).toEqual([]);
  const result=await save();
  expect(result).toMatchObject({matchedCount:1,pendingCount:0});
  expect(read()[0].import_source).toEqual(isPdf?{kind,sha256:pdfSha256}:{kind});
  expect(totals(read()[0].subject_scores)).toEqual(expected);
  const saved=await repo.listStudentExamResults(actor.id,student.id);
  expect(saved).toHaveLength(1);
  expect(saved[0].importId).toBe(result.importId);
  expect(totals(saved[0].subjects)).toEqual(expected);
  const again=await prepare();
  await expect(again()).rejects.toMatchObject({statusCode:409});
  expect(await repo.listStudentExamResults(actor.id,student.id)).toEqual(saved);
 }finally{db.close();vi.unstubAllEnvs()}
},30000);
