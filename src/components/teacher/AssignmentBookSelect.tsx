import {useId,useState,type SelectHTMLAttributes} from 'react';
import type {AssignmentBook} from '../../utils/teacherSchoolAssignment';
import {filterAssignmentBooks} from '../../utils/assignmentBookSearch';

type Props=SelectHTMLAttributes<HTMLSelectElement>&{
 books:AssignmentBook[];
 emptyLabel?:string;
 label?:string;
 selectedIds?:string[];
};

export function AssignmentBookSelect({books,selectedIds,emptyLabel='Kitap seçiniz',label='Kitap',...props}:Props){
 const [query,setQuery]=useState('');
 const generatedId=useId();
 const selectId=props.id??generatedId;
 const searchId=generatedId+'-search';
 const selected=selectedIds && new Set(selectedIds);
 const muted={color:'#64748b'};
 const normal={color:'#0f172a'};
 const matches=filterAssignmentBooks(books,query);
 const matchingIds=new Set(matches.map(book=>book.id));
 const retained=books.find(book=>book.id===props.value&&!matchingIds.has(book.id));
 const rows=[...(retained?[retained]:[]),...matches].map(book=>{
  const used=book.assignedStudentIds?.some(id=>!selected||selected.has(id));
  const publisher=book.publisher?.trim()||'Yayınevi belirtilmemiş';
  return {id:book.id,used,label:book.name+' · '+publisher+(used?' · Daha önce ödev verildi':'')+(book===retained?' · Seçili (arama dışında)':'')};
 });
 return <div className="space-y-1 text-sm">
  <label htmlFor={searchId} className="block font-medium">Kaynak ara</label>
  <div className="flex items-center gap-2">
   <input id={searchId} type="search" className={'min-w-0 flex-1 '+(props.className??'rounded-lg border p-2')} placeholder="Kitap adı veya yayınevi" value={query}
    disabled={props.disabled} autoComplete="off" onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}}/>
   {query&&<button type="button" className="shrink-0 text-blue-800 underline" disabled={props.disabled} onClick={()=>setQuery('')}>Aramayı temizle</button>}
  </div>
  {query.trim()&&<p role="status" className="text-xs text-slate-600">{matches.length?matches.length+' kaynak bulundu.':'Aramaya uygun kaynak bulunamadı.'}{retained?' Seçili kitap korunuyor.':''}</p>}
  <label htmlFor={selectId} className="block font-medium">{label}</label>
  <select {...props} id={selectId} style={rows.find(row=>row.id===props.value)?.used?muted:normal}>
   <option value="" style={normal}>{emptyLabel}</option>
   {rows.map(row=><option key={row.id} value={row.id} style={row.used?muted:normal}>{row.label}</option>)}
  </select>
 </div>;
}
