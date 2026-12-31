import {YKS_SECTIONS,type YksType,type ExamStudent,type YksRow,type YksFileSource} from './teacherSchoolExams.js';
import type {ExamPdfPage,ExamPdfTextItem} from '../types';
export const YKS_MAX_FILE_BYTES=5*1024*1024;
export const YKS_MAX_SHEET_ROWS=500;
export const YKS_MAX_COLUMNS=80;
export const YKS_MAX_BATCH=100;
export type YksImportCell=string|null; // null means non-literal/unsupported cell, not blank.
export type YksImportSheet={name:string;rows:YksImportCell[][]};
export type YksImportColumn={key:string;label:string;aliases:string[]};
export type YksColumnMapping=Record<string,number|null>;
const norm=(s:string)=>s.normalize('NFD').toLocaleLowerCase('tr-TR').replace(/\p{Diacritic}/gu,'').replace(/ı/g,'i').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const names=(s:string)=>s.trim().normalize('NFC').toLocaleLowerCase('tr-TR').replace(/\s+/g,' ');
const subjectAliases:Record<string,string[]>={TURKISH:['Türkçe','Türkçe testi'],SOCIAL:['Sosyal Bilimler','Sosyal'],MATH:['Temel Matematik','Matematik','Mat'],SCIENCE:['Fen Bilimleri','Fen'],LITERATURE_SOCIAL1:['Edebiyat–Sosyal 1','Edebiyat Sosyal 1','Türk Dili ve Edebiyatı Sosyal Bilimler 1','Edebiyat Sosyal Bilimler 1'],SOCIAL2:['Sosyal Bilimler 2','Sosyal 2'],LANGUAGE:['Yabancı Dil','Dil','İngilizce']};
export function yksColumns(type:YksType):YksImportColumn[]{
 return [{key:'number',label:'No',aliases:['No','Öğrenci No','Öğrenci Numarası','Okul No','Okul Numarası']},{key:'name',label:'Ad Soyad',aliases:['Ad Soyad','Adı Soyadı','Öğrenci Adı Soyadı','Öğrenci Ad Soyad','Adı ve Soyadı']}].concat(
 YKS_SECTIONS[type].flatMap(s=>(['D','Y'] as const).map(k=>({key:s.key+'_'+k,label:s.label+' '+k,aliases:(subjectAliases[s.key]??[s.label]).flatMap(a=>(k==='D'?['D','Doğru']:['Y','Yanlış']).map(b=>a+' '+b))}))));
}
function matchesHeader(value:string,column:YksImportColumn){return column.aliases.some(a=>norm(a)===norm(value));}
export function suggestYksMapping(row:YksImportCell[],type:YksType):YksColumnMapping{
 const mapping:YksColumnMapping={};for(const column of yksColumns(type)){
  const matches=row.flatMap((v,i)=>typeof v==='string'&&matchesHeader(v,column)?[i]:[]);
  mapping[column.key]=matches.length===1?matches[0]:null;
 }
 return mapping;
}
export function validYksMapping(mapping:YksColumnMapping,type:YksType,width:number){
 const columns=yksColumns(type);if(Object.keys(mapping).length!==columns.length||columns.some(c=>!Object.hasOwn(mapping,c.key)))return false;
 const indexes=columns.map(c=>mapping[c.key]).filter((x):x is number=>x!==null);
 if(indexes.some(i=>!Number.isSafeInteger(i)||i<0||i>=width)||new Set(indexes).size!==indexes.length||mapping.number===null||mapping.name===null)return false;
 let pairs=0;for(const s of YKS_SECTIONS[type]){
  const d=mapping[s.key+'_D'],y=mapping[s.key+'_Y'];if((d===null)!==(y===null))return false;if(d!==null)pairs++;else if(type!=='AYT')return false;
 }
 return pairs>0;
}
export function suggestYksHeader(sheet:YksImportSheet,type:YksType){
 let best=0,bestCount=-1;
 for(let i=0;i<Math.min(30,sheet.rows.length);i++){
  const mapping=suggestYksMapping(sheet.rows[i],type),count=Object.values(mapping).filter(x=>x!==null).length;
  if(count>bestCount){best=i;bestCount=count;}
  if(validYksMapping(mapping,type,sheet.rows[i].length))return i;
 }
 return best;
}
/** Never drops malformed or unmatched rows; row numbers refer to the source sheet. */
export function parseYksMappedRows(sheet:YksImportSheet,header:number,end:number,mapping:YksColumnMapping,type:YksType,students:ExamStudent[],start=header+1):YksRow[]{
 if(!Number.isSafeInteger(header)||!Number.isSafeInteger(end)||!Number.isSafeInteger(start)||header<0||start<=header||end<start||end>=sheet.rows.length)throw Error('Başlık ve son veri satırını kontrol edin.');
 const width=Math.max(...sheet.rows.map(r=>r.length));
 if(!validYksMapping(mapping,type,width))throw Error('Öğrenci numarası, ad-soyad ve doğru/yanlış sütunlarını ayrı ayrı eşleştirin. AYT dışında tüm testler zorunludur.');
 const rows:YksRow[]=[],seen=new Set<string>();
 for(let i=start;i<=end;i++){
  const cells=sheet.rows[i];if(cells.every(v=>v===''))continue;
  const invalid=(message:string):never=>{throw Error(sheet.name+' · '+(i+1)+'. satır: '+message);};
  const get=(key:string)=>{
   const idx=mapping[key];if(idx===null)return '';
   const v=idx>=cells.length?'':cells[idx];if(v===null)return invalid('Formül veya desteklenmeyen hücre var. Değer olarak kaydedin.');return v.trim();
  };
  const number=get('number'),label=get('name');if(!number||!label)invalid('Öğrenci numarası ve ad-soyad gerekli.');
  const matches=students.filter(s=>s.studentNumber!==null&&s.studentNumber.trim()===number&&names(s.name)===names(label));
  if(matches.length!==1)invalid('Okul numarası ve ad-soyad tek bir aktif lise öğrencisiyle tam eşleşmedi.');
  const student=matches[0];if(seen.has(student.id))invalid('Aynı öğrenci birden fazla kez listelenmiş.');seen.add(student.id);
  const scores=YKS_SECTIONS[type].flatMap(s=>{
   const a=get(s.key+'_D'),b=get(s.key+'_Y');if(type==='AYT'&&!a&&!b)return [];
   if(!/^\d{1,3}$/.test(a)||!/^\d{1,3}$/.test(b)||Number(a)+Number(b)>s.questions)invalid(s.label+' doğru/yanlış değerleri geçersiz.');
   return [{section:s.key,correct:Number(a),incorrect:Number(b)}];
  });
  if(!scores.length)invalid('En az bir test sonucu gerekli.');
  rows.push({studentId:student.id,expectedName:student.name,expectedNumber:student.studentNumber,scores});
  if(rows.length>YKS_MAX_BATCH)throw Error('Bir işlemde en fazla 100 öğrenci. Satır aralığını daraltın veya dosyayı bölün.');
 }
 if(!rows.length)throw Error('Seçili aralıkta öğrenci kaydı yok.');
 return rows;
}
export function literalYksExcelCell(value:unknown,numFmt:string|undefined):YksImportCell{
 if(value===null||value===undefined)return '';
 if(typeof value==='string')return value.length<=1000&&!/[\r\n]/.test(value)?value.trim():null;
 if(typeof value==='number'&&Number.isSafeInteger(value)&&value>=0){
  return numFmt&&/^0{2,12}$/.test(numFmt)?String(value).padStart(numFmt.length,'0'):String(value);
 }
 // Formulas, cached formula results, hyperlinks, dates, booleans and error cells are never imported.
 if(value&&typeof value==='object'&&'richText' in value&&Array.isArray(value.richText)&&value.richText.every(x=>x&&typeof x.text==='string')){
  return literalYksExcelCell(value.richText.map(x=>x.text).join(''),undefined);
 }
 return null;
}
/** Check ZIP central-directory bounds before invoking a document parser. No ZIP64 or encrypted archives. */
export function validateYksXlsxZip(data:ArrayBuffer){
 const view=new DataView(data);const bytes=view.byteLength;
 if(bytes<22||bytes>YKS_MAX_FILE_BYTES||view.getUint32(0,true)!==0x04034b50)throw Error('Geçerli ve en fazla 5 MB boyutunda XLSX dosyası gerekli.');
 let e=-1;for(let i=bytes-22;i>=Math.max(0,bytes-65557);i--){if(view.getUint32(i,true)===0x06054b50&&i+22+view.getUint16(i+20,true)===bytes){e=i;break;}}
 if(e<0)throw Error('Excel ZIP arşivi geçersiz.');
 const n=view.getUint16(e+10,true),size=view.getUint32(e+12,true),offset=view.getUint32(e+16,true);
 if(view.getUint16(e+4,true)||view.getUint16(e+6,true)||view.getUint16(e+8,true)!==n||n<1||n>500||offset+size!==e)throw Error('Excel arşivi çok büyük veya desteklenmiyor.');
 let p=offset,total=0;const seen=new Set<string>(),decoder=new TextDecoder();
 for(let i=0;i<n;i++){
  if(p+46>e||view.getUint32(p,true)!==0x02014b50)throw Error('Excel arşivi bozuk.');
  const flags=view.getUint16(p+8,true),method=view.getUint16(p+10,true),compressed=view.getUint32(p+20,true),expanded=view.getUint32(p+24,true),nameLen=view.getUint16(p+28,true),extra=view.getUint16(p+30,true),comment=view.getUint16(p+32,true),local=view.getUint32(p+42,true);
  const next=p+46+nameLen+extra+comment;total+=expanded;
  if(next>e||!nameLen||flags&1||![0,8].includes(method)||expanded>16*1024*1024||total>24*1024*1024||local+30>offset||compressed>bytes||view.getUint32(local,true)!==0x04034b50)throw Error('Excel arşivi güvenli boyut sınırlarını aşıyor veya desteklenmiyor.');
  const localName=view.getUint16(local+26,true),localExtra=view.getUint16(local+28,true);
  if(local+30+localName+localExtra+compressed>offset)throw Error('Excel arşivi bozuk.');
  const name=decoder.decode(new Uint8Array(data,p+46,nameLen)),localLabel=decoder.decode(new Uint8Array(data,local+30,localName));
  if(name!==localLabel||seen.has(name)||name.includes('..')||name.includes('\\')||name.startsWith('/')||/vbaProject|externalLinks/i.test(name))throw Error('Excel arşivi güvenli çalışma kitabı değil.');
  seen.add(name);p=next;
 }
 if(p!==e||!seen.has('[Content_Types].xml')||!seen.has('xl/workbook.xml'))throw Error('Geçerli XLSX çalışma kitabı bulunamadı.');
}
export async function readYksWorkbook(data:ArrayBuffer):Promise<YksImportSheet[]>{
 validateYksXlsxZip(data);
 const {default:ExcelJS}=await import('exceljs'),book=new ExcelJS.Workbook();
 try{await book.xlsx.load(data);}catch{throw Error('Excel çalışma kitabı okunamadı; geçerli XLSX biçiminde yeniden kaydedin.');}
 if(book.worksheets.length>15)throw Error('Excel dosyasında en fazla 15 çalışma sayfası kullanılabilir.');
 const sheets:YksImportSheet[]=[];
 for(const sheet of book.worksheets){
  if(sheet.state!=='visible')continue;
  if(sheet.rowCount>YKS_MAX_SHEET_ROWS||sheet.columnCount>YKS_MAX_COLUMNS)throw Error('Çalışma sayfası sınırı: 500 satır, 80 sütun. Dosyayı bölün.');
  const rows:YksImportCell[][]=[];
  for(let r=1;r<=sheet.rowCount;r++){
   const cells:YksImportCell[]=[];for(let c=1;c<=sheet.columnCount;c++){
    const cell=sheet.getCell(r,c);cells.push(cell.isMerged&&cell.master!==cell?null:literalYksExcelCell(cell.value,cell.numFmt));
   }
   rows.push(cells);
  }
  if(rows.length) sheets.push({name:sheet.name,rows});
 }
 if(!sheets.length)throw Error('Görünür ve dolu çalışma sayfası bulunamadı.');
 return sheets;
}
type PdfLine={y:number;items:ExamPdfTextItem[]};
function pdfLines(page:ExamPdfPage):PdfLine[]{
 const lines:PdfLine[]=[];
 for(const item of [...page.items].sort((a,b)=>b.y-a.y||a.x-b.x)){
  if(!item.text.trim())continue;
  if(![item.x,item.y,item.width].every(Number.isFinite)||item.width<0||item.text.length>1000)throw Error('PDF metin konumları geçersiz.');
  const last=lines[lines.length-1];if(last&&Math.abs(last.y-item.y)<=2){last.items.push(item);}else lines.push({y:item.y,items:[item]});
 }
 for(const l of lines)l.items.sort((a,b)=>a.x-b.x);
 return lines;
}
type PdfColumn={key:string;x:number;right:number};
function pdfHeader(line:PdfLine,type:YksType):PdfColumn[]|null{
 const fields=yksColumns(type),out:PdfColumn[]=[];let i=0;
 while(i<line.items.length){
  const candidates:{key:string;end:number}[]=[];
  for(let j=i;j<Math.min(i+6,line.items.length);j++){
   const label=line.items.slice(i,j+1).map(x=>x.text.trim()).join(' ');
   for(const c of fields)if(matchesHeader(label,c))candidates.push({key:c.key,end:j});
  }
  const best=candidates.sort((a,b)=>b.end-a.end)[0];if(!best)return null;
  if(out.some(c=>c.key===best.key))return null;
  const start=line.items[i],last=line.items[best.end];if(last.x<start.x)return null;
  out.push({key:best.key,x:start.x,right:last.x+last.width});i=best.end+1;
 }
 const mapping=Object.fromEntries(fields.map(c=>[c.key,out.findIndex(x=>x.key===c.key)===-1?null:out.findIndex(x=>x.key===c.key)])) as YksColumnMapping;
 if(!validYksMapping(mapping,type,out.length)||out.some((c,i)=>i>0&&c.x<=out[i-1].right))return null;
 return out;
}
function pdfDataCells(line:PdfLine,columns:PdfColumn[],type:YksType):YksImportCell[]{
 // Use geometric column boundaries, and refuse any item crossing a boundary.
 const bounds=columns.slice(1).map((c,i)=>(columns[i].right+c.x)/2);
 const cells=columns.map(()=>[] as string[]);
 for(const item of line.items){
  const left=item.x,right=left+item.width,center=(left+right)/2;
  if(bounds.some(b=>left<b-1&&right>b+1))throw Error('PDF hücresi birden çok sütuna taşıyor. Excel biçimini kullanın.');
  const index=bounds.findIndex(b=>center<b),i=index===-1?bounds.length:index;
  cells[i].push(item.text.trim());
 }
 return yksColumns(type).map(f=>{const index=columns.findIndex(c=>c.key===f.key);return index<0?'':cells[index].join(' ');});
}
// A publisher may print one subject heading centred over each explicit D/Y pair.
function groupedHeader(top:PdfLine,bottom:PdfLine,type:YksType):PdfColumn[]|null{
 const marks=bottom.items;
 if(!marks.length||marks.length%2||marks.some((x,i)=>!(i%2?['y','yanlis']:['d','dogru']).includes(norm(x.text))))return null;
 const identity=top.items.filter(x=>x.x+x.width<marks[0].x);
 const fields=yksColumns(type);
 let prefix:typeof identity=[];
 const groups:string[]=[];
 for(let i=0;i<marks.length;i+=2){
  const low=i===0?-Infinity:(marks[i-1].x+marks[i-1].width+marks[i].x)/2;
  const high=i+2===marks.length?Infinity:(marks[i+1].x+marks[i+1].width+marks[i+2].x)/2;
  const items=top.items.filter(x=>x.x+x.width/2>low&&x.x+x.width/2<=high);
  const split=i?0:identity.length;
  if(!i)prefix=items.slice(0,split);
  const subject=items.slice(split);
  if(!subject.length)return null;
  const center=(subject[0].x+subject[subject.length-1].x+subject[subject.length-1].width)/2;
  if(center<marks[i].x||center>marks[i+1].x+marks[i+1].width)return null;
  const label=subject.map(x=>x.text.trim()).join(' ');
  if(!fields.some(c=>matchesHeader(label+' D',c)))return null;
  groups.push(label);
 }
 return pdfHeader({y:bottom.y,items:[...prefix,...marks.map((m,i)=>({...m,text:groups[Math.floor(i/2)]+' '+m.text}))]},type);
}
export function readYksPdfPages(pages:ExamPdfPage[],type:YksType):YksImportSheet{
 if(!pages.length||pages.length>20)throw Error('PDF sayfa sınırı 20.');
 const fields=yksColumns(type),rows:YksImportCell[][]=[fields.map(f=>f.label)];let signature:string|null=null;
 for(const [pi,page] of pages.entries()){
  if(!page.items.length||page.items.length>8000)throw Error('PDF sayfa '+(pi+1)+': okunabilir metin tablosu bulunamadı veya sayfa çok büyük.');
  const lines=pdfLines(page);let columns:PdfColumn[]|null=null;
  for(let idx=0;idx<lines.length;idx++){
   const line=lines[idx];
   let header=pdfHeader(line,type);
   if(!header&&idx+1<lines.length){
    header=groupedHeader(line,lines[idx+1],type);
    if(header)idx++;
   }
   if(header){const key=header.map(c=>c.key).join('|');if(signature!==null&&signature!==key)throw Error('PDF sayfalarında sütun düzeni değişiyor.');signature=key;columns=header;continue;}
   if(!columns){if(line.items.length>1&&/^\d{1,12}$/.test(line.items[0].text.trim()))throw Error('PDF sayfa '+(pi+1)+': başlıktan önce öğrenci satırı bulundu.');continue;}
   const text=line.items.map(i=>i.text.trim()).join(' ');
   if(/^Sayfa\s+\d+\s*\/\s*\d+$/i.test(text))continue;
   try{rows.push(pdfDataCells(line,columns,type));}catch(e){throw Error('PDF sayfa '+(pi+1)+': '+(e instanceof Error?e.message:'Sütunlar okunamadı.'));}
   if(rows.length>YKS_MAX_BATCH+1)throw Error('PDF dosyasında en fazla 100 öğrenci satırı olabilir.');
  }
  if(!columns)throw Error('PDF sayfa '+(pi+1)+': seçilen sınav türüne ait No, Ad Soyad ve doğru/yanlış sütunları eşleştirilemedi. Tek satırlı veya ders altında D/Y çiftli başlık kullanın.');
 }
 if(rows.length<2)throw Error('PDF tablosunda öğrenci satırı bulunamadı.');
 return {name:'PDF tablosu',rows};
}

// PDF readers can transfer the buffer to a worker. Capture its source before reading.
export async function yksFileSource(format:'PDF'|'XLSX', bytes:ArrayBuffer):Promise<YksFileSource>{
  if(format==='XLSX') return {kind:'EXCEL'};
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return {kind:'PDF',sha256:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')};
}
