import type {AssignmentBook} from '../../utils/teacherSchoolAssignment';
import type {SelectHTMLAttributes} from 'react';

type Props=SelectHTMLAttributes<HTMLSelectElement>&{
 books:AssignmentBook[];
 emptyLabel?:string;
 selectedIds?:string[];
};

export function AssignmentBookSelect({books,selectedIds,emptyLabel='Kitap seçiniz',...props}:Props){
 const selected=selectedIds && new Set(selectedIds);
 const muted={color:'#64748b'};
 const normal={color:'#0f172a'};
 const rows=books.map(book=>{
  const used=book.assignedStudentIds?.some(id=>!selected||selected.has(id));
  const publisher=book.publisher?.trim()||'Yayınevi belirtilmemiş';
  return {id:book.id,used,label:book.name+' · '+publisher+(used?' · Daha önce ödev verildi':'')};
 });
 return <select {...props} style={rows.find(row=>row.id===props.value)?.used?muted:normal}>
  <option value="" style={normal}>{emptyLabel}</option>
  {rows.map(row=><option key={row.id} value={row.id} style={row.used?muted:normal}>{row.label}</option>)}
 </select>;
}
