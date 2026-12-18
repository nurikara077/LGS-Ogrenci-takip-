import {describe,it,expect} from 'vitest';
import ExcelJS from 'exceljs';
import {extractExamPdfPages} from '../../api/_lib/examResultsPdf';
import {readYksWorkbook,readYksPdfPages,parseYksMappedRows,suggestYksMapping,suggestYksHeader,validateYksXlsxZip,validYksMapping,literalYksExcelCell,yksColumns,type YksImportSheet} from '../utils/yksFileImport';
import {parseYksCreate} from '../utils/teacherSchoolExams';
import type {ExamPdfPage} from '../types';
const students=[{id:'s1',name:'Ali Kaya',studentNumber:'001',className:'11-A'},{id:'s2',name:'İpek Yılmaz',studentNumber:'002',className:'12-A'}];
const header=yksColumns('YDT').map(c=>c.label);
const file=(rows:string[][]):YksImportSheet=>({name:'Örnek',rows});
const parse=(sheet:YksImportSheet)=>parseYksMappedRows(sheet,0,sheet.rows.length-1,suggestYksMapping(sheet.rows[0],'YDT'),'YDT',students);
function buffer(data:ArrayBuffer|Uint8Array){return new Uint8Array(data).slice().buffer;}
describe('YKS Excel file import',()=>{
 it('loads an actual generated XLSX workbook, supports reordered columns and preserves leading zeros',async()=>{
  const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('Deneme');sheet.addRow(['Sınav raporu']);
  sheet.addRow(['Adı Soyadı','Yabancı Dil Yanlış','Okul No','Yabancı Dil Doğru','Puan']);
  sheet.addRow(['Ali Kaya',5,1,70,430]);sheet.getCell('C3').numFmt='000';
  sheet.addRow(['İpek Yılmaz',0,'002',80,500]);const other=book.addWorksheet('Diğer');other.addRow(['Not']);
  const sheets=await readYksWorkbook(buffer(await book.xlsx.writeBuffer()));
  expect(sheets.map(x=>x.name)).toEqual(['Deneme','Diğer']);
  const h=suggestYksHeader(sheets[0],'YDT');expect(h).toBe(1);
  const mapping=suggestYksMapping(sheets[0].rows[h],'YDT');
  expect(mapping).toEqual({number:2,name:0,LANGUAGE_D:3,LANGUAGE_Y:1});
  const rows=parseYksMappedRows(sheets[0],h,3,mapping,'YDT',students);
  expect(rows).toEqual([{studentId:'s1',expectedName:'Ali Kaya',expectedNumber:'001',scores:[{section:'LANGUAGE',correct:70,incorrect:5}]},{studentId:'s2',expectedName:'İpek Yılmaz',expectedNumber:'002',scores:[{section:'LANGUAGE',correct:80,incorrect:0}]}]);
  expect(parseYksCreate({requestId:'12345678-1234-4234-8234-123456789012',examType:'YDT',title:'Deneme',examDate:'2026-12-17',rows}).rows).toEqual(rows);
 });
 it('refuses invalid XLSX, duplicate columns, missing required values and cached formula cells',async()=>{
  expect(()=>validateYksXlsxZip(new ArrayBuffer(22))).toThrow();
  expect(literalYksExcelCell({formula:'1+1',result:2},undefined)).toBeNull();
  const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('Deneme');sheet.addRow(header);sheet.addRow(['001','Ali Kaya',{formula:'70',result:70},5]);
  const [loaded]=await readYksWorkbook(buffer(await book.xlsx.writeBuffer()));
  expect(()=>parse(loaded)).toThrow(/Formül/);
  expect(validYksMapping({number:0,name:0,LANGUAGE_D:2,LANGUAGE_Y:3},'YDT',4)).toBe(false);
  expect(()=>parse(file([header,['001','Ali Kaya','70','']]))).toThrow();
 });
 it('requires exact student identity, refuses duplicate rows and invalid totals without partially saving',()=>{
  for(const rows of [
   [header,['1','Ali Kaya','70','5']],
   [header,['001','Another Name','70','5']],
   [header,['001','Ali Kaya','71','10']],
   [header,['001','Ali Kaya','70','5'],['001','Ali Kaya','70','5']],
   [header,['001','Ali Kaya','70','5'],['','', '0','0']],
  ])expect(()=>parse(file(rows))).toThrow();
 });
 it('allows explicitly omitted AYT tests, but not a missing half pair; respects selected row range',()=>{
  const columns=['No','Ad Soyad','Matematik D','Matematik Y'];
  const sheet=file([columns,['001','Ali Kaya','20','4'],['002','İpek Yılmaz','19','3'],['Footer']]);
  const mapping=suggestYksMapping(columns,'AYT');
  const rows=parseYksMappedRows(sheet,0,2,mapping,'AYT',students,2);
  expect(rows).toEqual([{studentId:'s2',expectedName:'İpek Yılmaz',expectedNumber:'002',scores:[{section:'MATH',correct:19,incorrect:3}]}]);
  expect(()=>parseYksMappedRows(sheet,0,3,mapping,'AYT',students)).toThrow(/4\. satır/);
  expect(validYksMapping({...mapping,MATH_Y:null},'AYT',4)).toBe(false);
  expect(validYksMapping(suggestYksMapping(columns,'TYT'),'TYT',4)).toBe(false);
 });
});
const item=(text:string,x:number,y:number,width:number)=>({text,x,y,width});
const pdfHeader=[item('No',10,700,15),item('Ad Soyad',70,700,46),item('Yabancı Dil D',270,700,60),item('Yabancı Dil Y',400,700,60)];
const row=(number:string,name:string,d:string,y:string,level=670)=>[item(number,10,level,15),item(name,70,level,70),item(d,290,level,12),item(y,420,level,12)];
function makePdf():Uint8Array{
 const stream=['BT /F1 10 Tf 10 700 Td (No) Tj ET','BT /F1 10 Tf 70 700 Td (Ad Soyad) Tj ET','BT /F1 10 Tf 270 700 Td (Yabanci Dil D) Tj ET','BT /F1 10 Tf 400 700 Td (Yabanci Dil Y) Tj ET','BT /F1 10 Tf 10 670 Td (001) Tj ET','BT /F1 10 Tf 70 670 Td (Ali Kaya) Tj ET','BT /F1 10 Tf 290 670 Td (70) Tj ET','BT /F1 10 Tf 420 670 Td (5) Tj ET'].join('\n');
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 let pdf='%PDF-1.4\n';const offsets=[0];objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
 const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n';for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,'0')+' 00000 n \n';pdf+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new TextEncoder().encode(pdf);
}
describe('YKS text PDF import',()=>{
 it('reads actual selectable text from a generated PDF and matches the result',async()=>{
  const pages=await extractExamPdfPages(makePdf());
  expect(parse(readYksPdfPages(pages,'YDT'))).toEqual([{studentId:'s1',expectedName:'Ali Kaya',expectedNumber:'001',scores:[{section:'LANGUAGE',correct:70,incorrect:5}]}]);
 });
 it('requires readable, repeated explicit headers and rejects ambiguous crossing columns',()=>{
  const first:ExamPdfPage={items:[...pdfHeader,...row('001','Ali Kaya','70','5')]};
  expect(parse(readYksPdfPages([first,{items:[...pdfHeader,...row('002','İpek Yılmaz','80','0')]}],'YDT'))).toHaveLength(2);
  expect(()=>readYksPdfPages([{items:[]}],'YDT')).toThrow();
  expect(()=>readYksPdfPages([first,{items:row('002','İpek Yılmaz','80','0')}],'YDT')).toThrow();
  expect(()=>readYksPdfPages([first],'TYT')).toThrow();
  expect(()=>readYksPdfPages([{items:[...pdfHeader,...row('001','Ali Kaya','70','5').map(x=>x.text==='Ali Kaya'?{...x,width:230}:x)]}],'YDT')).toThrow(/taşıyor/);
 });
 it('preserves absent AYT cells; never treats a missing half pair as zero',()=>{
  const h=[item('No',10,700,15),item('Ad Soyad',70,700,46),item('Matematik D',270,700,60),item('Matematik Y',400,700,60)];
  const sheet=readYksPdfPages([{items:[...h,...row('001','Ali Kaya','20','4')]}],'AYT');
  const mapping=suggestYksMapping(sheet.rows[0],'AYT');
  expect(parseYksMappedRows(sheet,0,1,mapping,'AYT',students)[0].scores).toEqual([{section:'MATH',correct:20,incorrect:4}]);
  const missing=readYksPdfPages([{items:[...h,...row('001','Ali Kaya','20','4').filter(x=>x.text!=='4')]}],'AYT');
  expect(()=>parseYksMappedRows(missing,0,1,mapping,'AYT',students)).toThrow();
 });
});

it('accepts centred two-row subject headers and rejects reversed marks',()=>{
 const top=[item('No',10,700,15),item('Ad Soyad',70,700,46),item('Matematik',320,700,60)];
 const page=(a:string,b:string)=>({items:[...top,item(a,290,685,12),item(b,420,685,12),...row('001','Ali Kaya','20','4',660)]});
 const [header,values]=readYksPdfPages([page('D','Y')],'AYT').rows;
 expect(values.slice(0,2)).toEqual(['001','Ali Kaya']);
 expect(values[header.indexOf('Matematik D')]).toBe('20');
 expect(values[header.indexOf('Matematik Y')]).toBe('4');
 expect(values[header.indexOf('Fen Bilimleri D')]).toBe('');
 expect(()=>readYksPdfPages([page('Y','D')],'AYT')).toThrow();
});
