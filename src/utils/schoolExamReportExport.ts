export type ExportCell=string|number|null;
export type ReportSection={title:string;headers:string[];rows:ExportCell[][]};
export async function downloadExamWorkbook(title:string,meta:string[],sections:ReportSection[],stillAllowed:()=>boolean){
 const {Workbook}=await import('exceljs');
 if(!stillAllowed())return;
 const book=new Workbook();
 const sheet=book.addWorksheet('Sınav analizi');sheet.addRow([title]);for(const line of meta)sheet.addRow([line]);
 for(const section of sections){
  sheet.addRow([]);sheet.addRow([section.title]).font={bold:true};const header=sheet.addRow(section.headers);header.font={bold:true,color:{argb:'FFFFFFFF'}};header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF1E3A8A'}};
  for(const row of section.rows)sheet.addRow(row);
 }
 sheet.columns.forEach((c,i)=>{c.width=i===0?34:i===1?28:18;});
 const buffer=await book.xlsx.writeBuffer();if(!stillAllowed())return;
 const blob=new Blob([buffer as unknown as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='tarhan360-sinav-analizi.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function printExamReport(title:string,meta:string[],sections:ReportSection[]){
 // A separate same-origin print document: textContent, never interpolate names into HTML.
 const w=window.open('','_blank');if(!w)throw Error('Yazdırma penceresi açılamadı. Açılır pencereye izin verin.');
 w.opener=null;const d=w.document;d.title=title;d.documentElement.lang='tr';const style=d.createElement('style');
 style.textContent='body{font:12px system-ui,sans-serif;color:#172033;padding:24px}h1{font-size:21px}h2{font-size:15px;margin-top:24px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:7px;text-align:left}th{background:#e8eef7}thead{display:table-header-group}tr{break-inside:avoid}@media print{body{padding:0}}';
 d.head.append(style);const append=(tag:string,value:string,parent:HTMLElement=d.body)=>{const el=d.createElement(tag);el.textContent=value;parent.append(el);return el;};
 append('h1',title);for(const line of meta)append('p',line);
 for(const section of sections){append('h2',section.title);const table=d.createElement('table'),head=table.createTHead().insertRow();for(const label of section.headers)append('th',label,head);const body=table.createTBody();for(const row of section.rows){const tr=body.insertRow();for(const c of row)append('td',c===null?'—':String(c),tr);}d.body.append(table);}
 w.focus();w.print();
}
