import {existsSync} from 'node:fs';
import {build} from 'esbuild';
import {test,expect} from 'vitest';
import {chromium,type Page} from 'playwright';

const chrome=process.env.CHROME_PATH??(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome');
const browserTest=test.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS);
const labels=['Türkçe','Sosyal','Din Kültürü','İngilizce','Matematik','Fen'];
const keys=['turkish','social','religion','english','math','science'];
const names=Array.from({length:1000},(_,i)=>({id:'candidate-'+i,name:'Aday '+String(i).padStart(4,'0'),studentNumber:String(3000+i),
 classId:'class-a',className:'8-A',gradeLevel:8,edit:{email:'synthetic@example.invalid',phone:null,parentPhone:null,notes:null,version:'a'.repeat(64),singleSchool:true,canMove:true}}));
const pdfRows=Array.from({length:500},(_,i)=>({index:i+1,studentNumber:String(1000+i),studentName:'Sentetik '+i,studentLabel:(1000+i)+' Sentetik '+i,
 subjects:keys.map((key,j)=>({subjectId:key,subjectName:labels[j],correct:5,incorrect:1,questionCount:20}))}));
const excelRows=Array.from({length:500},(_,i)=>({rowNumber:i+2,studentNumber:String(1000+i),studentName:'Sentetik '+i,className:'8-A',
 subjects:Object.fromEntries(keys.map(key=>[key,{correct:5,incorrect:1,questionCount:20}]))}));
const summary=(rows:any[])=>({rows,matchedCount:rows.filter(r=>!r.excluded&&r.matchedStudentId).length,pendingCount:rows.filter(r=>!r.excluded&&!r.matchedStudentId).length,excludedCount:rows.filter(r=>r.excluded).length});
const token='synthetic-preview-token';
const pdfPreview=(rows:any[])=>({...summary(rows),previewToken:token,detectedExamName:'Sentetik PDF',detectedExamDate:'2026-12-20'});
const excelPreview=(rows:any[])=>({...summary(rows),previewToken:token});
const queue=Array.from({length:26},(_,i)=>({id:'review-'+i,importId:'synthetic',title:'Sentetik deneme',examDate:'2026-12-20',studentLabel:'İnceleme '+i,subjects:pdfRows[0].subjects}));
const mapping={sheetName:'Sheet1',headerRow:1,headerHeight:1,studentNumberColumn:1,studentNameColumn:2,classNameColumn:9,subjects:Object.fromEntries(keys.map((key,i)=>[key,{combined:i+3}]))};

browserTest('228 full admin review uses one bounded candidate picker and keeps all 500 draft rows',async()=>{
 const bundle=await build({stdin:{contents:`
 import React from 'react';import {createRoot} from 'react-dom/client';
 import {AdminExamResultsView} from './src/components/admin/AdminExamResultsView';
 createRoot(document.getElementById('root')).render(<AdminExamResultsView hideYks/>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,minify:true,loader:{'.css':'empty'},define:{'process.env.NODE_ENV':'"production"','import.meta.url':JSON.stringify('http://localhost/module.js')},plugins:[{name:'synthetic-exam-input',setup(b){
 b.onResolve({filter:/(AppContext|AdminYksResultsSection|examPdfClient|okulistikExcelParser|examImportFileValidation)$/},args=>({path:args.path.split('/').pop()!,namespace:'synthetic-exam'}));
 b.onLoad({filter:/.*/,namespace:'synthetic-exam'},args=>{
  if(args.path==='AppContext')return {contents:"export const useApp=()=>({currentUser:{role:'INSTITUTE_ADMIN',id:'admin',organizationId:'org'},studentProfiles:[],users:[],classes:[]})"};
  if(args.path==='AdminYksResultsSection')return {contents:'export const AdminYksResultsSection=()=>null'};
  if(args.path==='examPdfClient')return {contents:'export const extractExamPdfPagesInBrowser=async()=>[]'};
  if(args.path==='examImportFileValidation')return {contents:'export const validateExamImportFile=async()=>({valid:true})'};
  return {contents:`export const EXCEL_SUBJECT_KEYS=${JSON.stringify(keys)};export const analyzeOkulistikExcel=async()=>({selectedSheetName:'Sheet1',issues:[],sheets:[{sheetName:'Sheet1',compatible:true,suggestedMapping:${JSON.stringify(mapping)},columnOptions:[],warnings:[]}]}); export const parseOkulistikExcelWithMapping=async()=>({rows:${JSON.stringify(excelRows)},detectedExamName:'Sentetik Excel',detectedExamDate:'2026-12-20'})`};
 });
 }}]});
 const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{channel:'chrome'});
 const p=await browser.newPage();p.setDefaultTimeout(10000);
 const writes:string[]=[],errors:string[]=[],validated:Record<string,any>={};
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),ok=(data:unknown)=>route.fulfill({json:{success:true,data}});
   if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<div id="root"></div>'});
   if(url.pathname==='/api/data')return ok({educationLevel:'MIDDLE_SCHOOL',kind:'STUDENTS',allowedLevels:['MIDDLE_SCHOOL'],students:names,studentCount:1000,
    classes:[{id:'class-a',name:'8-A',gradeLevel:8,academicYear:'2026-2027'}],classCount:1,teachers:[],teacherCount:0,resources:[],resourceCount:0,subjects:[],subjectCount:0});
   if(url.pathname==='/api/exam-results'){
    if(req.method()==='GET')return ok(url.searchParams.get('action')==='review'?queue:[]);
    const body=req.postDataJSON();
    if(body.action==='preview-pdf')return ok(pdfPreview(pdfRows));
    if(body.action==='preview-excel')return ok(excelPreview(excelRows));
    if(body.action==='revalidate-pdf'||body.action==='revalidate-excel'){
     validated[body.action]=body;return ok(body.action==='revalidate-pdf'?pdfPreview(body.rows):{...excelPreview(body.rows),corrected:true});
    }
    writes.push(body.action);return route.fulfill({status:403,json:{success:false}});
   }
   return route.abort();
  });
  await p.goto('http://localhost/');
  await p.addScriptTag({content:bundle.outputFiles[0].text});
  const input=p.locator('#exam-results-file'),dialog=p.getByRole('dialog',{name:'Öğrenci seçimi'});
  const candidate=dialog.locator('[data-candidate-id]');
  const openPicker=async(region:ReturnType<Page['locator']>,label:string,id:string)=>{
   const button=region.getByRole('button',{name:label,exact:true});
   const started=performance.now();
   await button.click();await dialog.waitFor();expect(await candidate.count()).toBe(25);
   await dialog.getByRole('searchbox',{name:'Aday ara'}).fill('Aday '+String(Number(id.split('-')[1])).padStart(4,'0'));
   await dialog.locator('[data-candidate-id="'+id+'"]').click();
   await dialog.waitFor({state:'detached'});
   await expect.poll(()=>button.textContent()).toContain('Aday '+String(Number(id.split('-')[1])).padStart(4,'0'));
   return Math.round(performance.now()-started);
  };
  await input.setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-synthetic')});
  const pdf=p.locator('section[aria-labelledby="pdf-preview-heading"]');
  const pdfStart=performance.now();
  await p.getByRole('button',{name:'PDF’yi önizle'}).click();await pdf.waitFor();
  const pdfOpen=Math.round(performance.now()-pdfStart);
  expect(await pdf.getByRole('button',{name:/öğrenci eşleştirmesi/}).count()).toBe(25);
  expect(await candidate.count()).toBe(0);
  const pdfCorrection=await openPicker(pdf,'1000 Sentetik 0 öğrenci eşleştirmesi','candidate-999');
  await pdf.getByLabel('1000 Sentetik 0 düzeltme nedeni').fill('Sentetik PDF düzeltmesi');
  await pdf.getByLabel('1000 Sentetik 0 Matematik doğru').fill('12');
  await pdf.getByLabel('PDF sonuçları sayfa',{exact:true}).selectOption({value:'19'});
  await expect.poll(()=>pdf.getByRole('button',{name:'1499 Sentetik 499 öğrenci eşleştirmesi',exact:true}).count()).toBe(1);
  await pdf.getByLabel('PDF sonuçları durum filtresi',{exact:true}).selectOption('matched');
  expect(await pdf.getByLabel('1000 Sentetik 0 düzeltme nedeni').inputValue()).toBe('Sentetik PDF düzeltmesi');
  expect(await pdf.getByLabel('1000 Sentetik 0 Matematik doğru').inputValue()).toBe('12');
  await pdf.getByRole('button',{name:'Düzeltmeleri doğrula'}).click();
  await expect.poll(()=>validated['revalidate-pdf']?.rows.length).toBe(500);
  expect(validated['revalidate-pdf'].rows[0]).toMatchObject({matchedStudentId:'candidate-999',correctionReason:'Sentetik PDF düzeltmesi'});
  expect(validated['revalidate-pdf'].rows[0].subjects.find((x:any)=>x.subjectId==='math').correct).toBe(12);

  await p.getByText('Düzeltmeler sunucuda doğrulandı ve önizleme yeniden imzalandı. Artık kontrol edip kaydedebilirsiniz.',{exact:true}).waitFor();
  const excelStart=performance.now();
  await input.setInputFiles({name:'synthetic.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from('synthetic')});
  const excel=p.locator('section[aria-labelledby="excel-preview-heading"]');await excel.waitFor();
  const excelOpen=Math.round(performance.now()-excelStart);
  expect(await excel.getByRole('button',{name:/öğrenci eşleştirmesi/}).count()).toBe(25);
  const excelCorrection=await openPicker(excel,'1000 öğrenci eşleştirmesi','candidate-998');
  await excel.getByLabel('1000 düzeltme nedeni').fill('Sentetik Excel düzeltmesi');
  await excel.getByLabel('1000 Matematik doğru').fill('13');
  await excel.getByLabel('Excel sonuçları sayfa',{exact:true}).selectOption({value:'19'});
  await expect.poll(()=>excel.getByRole('button',{name:'1499 öğrenci eşleştirmesi',exact:true}).count()).toBe(1);
  await excel.getByLabel('Excel sonuçları durum filtresi',{exact:true}).selectOption('matched');
  expect(await excel.getByLabel('1000 düzeltme nedeni').inputValue()).toBe('Sentetik Excel düzeltmesi');
  expect(await excel.getByLabel('1000 Matematik doğru').inputValue()).toBe('13');
  await excel.getByRole('button',{name:'Düzeltmeleri doğrula'}).click();
  await expect.poll(()=>validated['revalidate-excel']?.rows.length).toBe(500);
  expect(validated['revalidate-excel'].rows[0]).toMatchObject({matchedStudentId:'candidate-998',correctionReason:'Sentetik Excel düzeltmesi',subjects:{math:{correct:13}}});

  await p.getByText('Excel düzeltmeleri sunucuda doğrulandı ve önizleme yeniden imzalandı.',{exact:true}).waitFor();
  const review=p.locator('section[aria-labelledby="exam-results-review-heading"]');
  expect(await review.getByRole('button',{name:/öğrenci eşleştirmesi/}).count()).toBe(25);
  await openPicker(review,'İnceleme 0 öğrenci eşleştirmesi','candidate-997');
  await review.getByLabel('Onay kuyruğu sayfa',{exact:true}).selectOption({value:'1'});
  await expect.poll(()=>review.getByRole('button',{name:'İnceleme 25 öğrenci eşleştirmesi',exact:true}).count()).toBe(1);
  await review.getByLabel('Onay kuyruğu sayfa',{exact:true}).selectOption({value:'0'});
  expect(await review.getByRole('button',{name:'İnceleme 0 öğrenci eşleştirmesi',exact:true}).textContent()).toContain('Aday 0997');
  expect(writes).toEqual([]);expect(errors).toEqual([]);
  console.log('228 METRICS '+JSON.stringify({sourceRows:500,candidates:1000,baselineCandidateOptions:500000,closedCandidateOptions:0,openCandidateOptions:25,pdfOpenMs:pdfOpen,pdfCorrectionMs:pdfCorrection,excelOpenMs:excelOpen,excelCorrectionMs:excelCorrection}));
 }finally{await browser.close();}
},90000);
