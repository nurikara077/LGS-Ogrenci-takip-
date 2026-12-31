import React from 'react';
import {BookOpen} from 'lucide-react';

type Book={name:string;subjectName:string;publisher?:string|null;startPage:number|null;endPage:number|null;gradeLevel?:number};
type Props={key?:string;book:Book;done?:number|null;total?:number|null;aggregate?:boolean;children?:React.ReactNode};

export function BookCard({book,done,total,aggregate,children}:Props){
 const {startPage:lo,endPage:hi}=book;
 const range=lo!==null&&hi!==null&&lo>0&&hi>=lo;
 const percent=total&&total>0&&done!=null&&done>=0&&done<=total?
  (done===total?100:Math.floor(done*100/total)):null;
 const complete=percent===100;
 return <article className="flex min-w-0 flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm [overflow-wrap:anywhere] sm:p-5">
  <div className="flex items-start gap-3">
   <span className="shrink-0 rounded-xl bg-indigo-50 p-3 text-indigo-700"><BookOpen aria-hidden="true" size={22}/></span>
   <div className="min-w-0">
    <p className="text-xs font-semibold text-indigo-800">{book.publisher?.trim()||'Yayınevi belirtilmemiş'}</p>
    <h3 className="mt-1 text-base font-bold leading-snug">{book.name}</h3>
   </div>
  </div>
  <div className="flex flex-wrap items-center gap-2 text-xs">
   <span className="rounded-lg bg-blue-50 px-2 py-1 font-semibold text-blue-900">{book.subjectName}</span>
   {book.gradeLevel&&<span>{book.gradeLevel}. sınıf</span>}
   <span className="text-slate-600">{range?(aggregate?'Kitap · ':'')+'Sayfa '+lo+'–'+hi:'Sayfa aralığı tanımlı değil'}</span>
  </div>
  <div className="rounded-xl bg-slate-50 p-3 text-sm">
   <div className="flex flex-wrap items-center justify-between gap-1">
    <span className="font-medium">{aggregate?'Toplam öğrenci ilerlemesi':'Sayfa ilerlemesi'}</span>
    {percent!==null&&<strong className={complete?'text-emerald-800':'text-indigo-800'}>%{percent}</strong>}
   </div>
   {percent===null?<p className="mt-1 text-xs text-slate-600">İlerleme hesaplanamadı.</p>:<>
    <progress aria-label={book.name+' sayfa ilerlemesi'} className="my-2 block h-2 w-full accent-indigo-600" value={done!} max={total!}/>
    <div className="flex flex-wrap justify-between gap-1 text-xs text-slate-600">
     <span>{done}/{total} sayfa</span>
     {complete?<strong className="text-emerald-800">Tamamlandı</strong>:<span>{total!-done!} sayfa kaldı</span>}
    </div>
   </>}
  </div>
  {children}
 </article>;
}
