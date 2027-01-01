import type {ExamReviewFilter} from '../../utils/examReviewPagination';

type PageInfo={page:number;pageCount:number;total:number;start:number;end:number};
export function ExamPageNavigation({info,onPage,label,disabled=false}:{info:PageInfo;onPage:(page:number)=>void;label:string;disabled?:boolean}){
 return <div className="flex flex-wrap items-center gap-2 text-sm" aria-label={label}>
  <span role="status">{info.start}–{info.end} / {info.total}</span>
  <button type="button" disabled={disabled||info.page===0} onClick={()=>onPage(info.page-1)} className="rounded border px-3 py-2 disabled:opacity-50">Geri</button>
  <label className="flex items-center gap-1">Sayfa <select aria-label={label+' sayfa'} value={info.page} disabled={disabled||info.pageCount===1} onChange={e=>onPage(Number(e.target.value))} className="rounded border p-2">
   {Array.from({length:info.pageCount},(_,i)=><option key={i} value={i}>{i+1}</option>)}
  </select> / {info.pageCount}</label>
  <button type="button" disabled={disabled||info.page+1>=info.pageCount} onClick={()=>onPage(info.page+1)} className="rounded border px-3 py-2 disabled:opacity-50">İleri</button>
 </div>;
}
export function ExamReviewNavigation({info,filter,onFilter,onPage,label,disabled=false}:{info:PageInfo&{counts:{matched:number;unmatched:number;excluded:number}};filter:ExamReviewFilter;onFilter:(v:ExamReviewFilter)=>void;onPage:(page:number)=>void;label:string;disabled?:boolean}){
 const {counts}=info;
 return <div className="flex flex-wrap gap-3 items-end justify-between" aria-label={label}>
  <label className="text-sm font-medium">Durum filtresi<select aria-label={label+' durum filtresi'} value={filter} disabled={disabled} onChange={e=>onFilter(e.target.value as ExamReviewFilter)} className="ml-2 rounded border bg-white px-2 py-2">
   <option value="all">Tümü ({counts.matched+counts.unmatched+counts.excluded})</option>
   <option value="matched">Eşleşen ({counts.matched})</option>
   <option value="unmatched">İnceleme ({counts.unmatched})</option>
   <option value="excluded">Hariç ({counts.excluded})</option>
  </select></label>
  <ExamPageNavigation info={info} onPage={onPage} label={label} disabled={disabled}/>
 </div>;
}
