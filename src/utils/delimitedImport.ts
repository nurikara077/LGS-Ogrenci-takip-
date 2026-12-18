// Small, bounded CSV/TSV reader for user-selected files and spreadsheet paste.
// Quoted fields, escaped quotes, CRLF and UTF-8 BOM are supported. No formulas are evaluated.
export const IMPORT_MAX_BYTES=256*1024;
export function parseDelimitedRows(input:string,maxRows=100):string[][]{
 if(input.length>IMPORT_MAX_BYTES)throw Error('Dosya çok büyük.');
 const text=input.replace(/^\uFEFF/,'');
 if(!text.trim())throw Error('Satır bulunamadı.');
 // Detect the separator from the first nonblank physical row, outside quotes.
 let quote=false;const counts:Record<string,number>={'\t':0,';':0,',':0};
 for(let i=0;i<text.length;i++){
  const c=text[i];if(c==='"'){if(quote&&text[i+1]==='"'){i++;continue;}quote=!quote;}
  else if(!quote&&(c==='\n'||c==='\r')){if(Object.values(counts).some(n=>n>0)||text.slice(0,i).trim())break;}
  else if(!quote&&c in counts)counts[c]++;
 }
 const sep=counts['\t']?'\t':counts[';']?';':',';
 const rows:string[][]=[];let row:string[]=[],value='',state:'OPEN'|'QUOTED'|'CLOSED'='OPEN';
 const field=()=>{row.push(value.trim());value='';state='OPEN';};
 const line=()=>{field();if(row.some(v=>v!=='')){rows.push(row);if(rows.length>maxRows)throw Error('En fazla '+maxRows+' satır yüklenebilir.');}row=[];};
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(state==='QUOTED'){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else state='CLOSED';}else if(c==='\n'||c==='\r')throw Error('Hücre içinde satır sonu kullanmayın.');else value+=c;continue;}
  if(c===sep){field();continue;}
  if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;line();continue;}
  if(state==='CLOSED'){if(c===' ')continue;throw Error('Geçersiz tırnaklı hücre.');}
  if(c==='"'){if(value.trim())throw Error('Geçersiz tırnaklı hücre.');value='';state='QUOTED';}else value+=c;
 }
 if(state==='QUOTED')throw Error('Kapanmamış tırnak.');
 line();if(!rows.length)throw Error('Satır bulunamadı.');return rows;
}
export function optionalHeader(rows:string[][],header:string[]):string[][]{
 const first=rows[0];return first.length===header.length&&first.every((c,i)=>c.toLocaleLowerCase('tr-TR')===header[i].toLocaleLowerCase('tr-TR'))?rows.slice(1):rows;
}
export async function readCsvFile(file:File):Promise<string>{
 if(!/\.(csv|tsv|txt)$/i.test(file.name)||file.size>IMPORT_MAX_BYTES)throw Error('UTF-8 CSV/TSV dosyası seçin (en çok 256 KB).');
 return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
}
