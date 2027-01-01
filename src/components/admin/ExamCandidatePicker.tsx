import {useEffect,useMemo,useRef,useState} from 'react';
import type {ExamStudentOption} from '../../utils/examStudentOptions';
import {searchExamCandidates} from '../../utils/examReviewPagination';
import {ExamPageNavigation} from './ExamReviewNavigation';

export function ExamCandidatePicker({students,label,selectedId,onChoose,onClose}:{students:readonly ExamStudentOption[];label:string;selectedId?:string;onChoose:(id:string|undefined)=>void;onClose:()=>void}){
 const [query,setQuery]=useState('');
 const [page,setPage]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null),search=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  const element=dialog.current;if(!element)return;
  if(!element.open)element.showModal();
  search.current?.focus();
  return()=>{if(element.open)element.close();};
 },[]);
 const result=useMemo(()=>searchExamCandidates(students,query,page),[students,query,page]);
 return <dialog ref={dialog} aria-label="Öğrenci seçimi" onCancel={e=>{e.preventDefault();onClose();}} className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-lg rounded-xl border bg-white p-4 shadow-xl backdrop:bg-black/40">
  <div className="flex items-center justify-between gap-3"><h3 className="font-bold">Öğrenci seçimi</h3><button type="button" onClick={onClose} className="rounded border px-3 py-2 text-sm">Vazgeç</button></div>
  <p className="mt-2 break-words text-sm text-slate-700">{label}</p>
  <label className="mt-3 block text-sm font-medium">Aday ara<input ref={search} type="search" value={query} placeholder="Ad, sınıf veya maskeli numara" onChange={e=>{setQuery(e.target.value);setPage(0);}} className="mt-1 w-full rounded border p-2"/></label>
  <div className="mt-3 space-y-1 max-h-[42vh] overflow-y-auto" aria-label="Aday sonuçları">
   {result.items.map(student=><button type="button" key={student.id} disabled={student.ambiguous} aria-pressed={student.id===selectedId} data-candidate-id={student.id} onClick={()=>onChoose(student.id)} className="block w-full break-words rounded border p-2 text-left text-sm aria-pressed:bg-blue-50 disabled:opacity-50">{student.label}</button>)}
   {!result.total&&<p role="status" className="text-sm text-slate-600">Aday bulunamadı.</p>}
  </div>
  <div className="mt-3"><ExamPageNavigation info={result} onPage={setPage} label="Aday listesi"/></div>
  {selectedId&&<button type="button" className="mt-3 rounded border px-3 py-2 text-sm" onClick={()=>onChoose(undefined)}>Seçimi kaldır</button>}
 </dialog>;
}
