import React from 'react';
import type {PageBand,ResourceStudent} from '../../utils/teacherSchoolResources';

const styles={
 GREEN:['bg-emerald-700 text-white','Yeşil','Onaylandı','✓'],
 YELLOW:['bg-yellow-300 text-yellow-950','Sarı','Onay bekliyor','…'],
 BLUE:['bg-blue-700 text-white','Mavi','Geç tamamlandı ve onaylandı','↗'],
 RED:['bg-red-700 text-white','Kırmızı','Gecikti veya reddedildi','!'],
 WHITE:['bg-white text-slate-700 border border-slate-300','Beyaz','Planlandı veya boş','–'],
} as const;
type Color=keyof typeof styles;
const blockSize=100;

export function pageWindow(bands:PageBand[],first:number,last:number){
 const pages:Color[]=Array(last-first+1).fill('WHITE');
 for(const band of bands){
  if(band.start>last)break;
  if(band.end>=first)pages.fill(band.color,Math.max(0,band.start-first),band.end-first+1);
 }
 return pages;
}

export function StudentBookPages({student,position,onPosition}:{
 student:ResourceStudent; position:number|undefined; onPosition:(offset:number|undefined)=>void;
}){
 const {startPage:start,endPage:end,pageColors:bands}=student;
 const open=position!==undefined,offset=position??0;
 if(!start||!end||end<start)return <p className="text-xs text-slate-600">Sayfa aralığı tanımlı değil.</p>;
 if(!bands)return <p className="text-xs text-slate-600">Sayfa durumları alınamadı. Kaynakları yenileyin.</p>;
 const first=start+offset,last=Math.min(first+blockSize-1,end);
 return <details className="border-t pt-2" open={open} onToggle={e=>{
   if(e.currentTarget.isConnected&&e.currentTarget.open!==open)onPosition(open?undefined:0);
  }}>
  <summary className="cursor-pointer text-sm font-semibold text-blue-900" aria-label={student.name+' sayfa takibi'}>
   Sayfa takibi · {start}–{end}
  </summary>
  {open&&<div className="mt-3 space-y-3">
   <p className="text-xs leading-5 text-slate-600">Renkler ödev ve onay durumunu gösterir. İlerleme sayacı yalnızca çalışma kaydı bulunan sayfaları sayar.</p>
   <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-700">
    {Object.entries(styles).map(([color,[css,name,label,sign]])=><li key={color} className="flex items-center gap-1.5">
     <span className={'grid h-5 w-5 place-items-center rounded font-bold '+css} aria-hidden="true">{sign}</span>
     <span className="sr-only">{name} · </span>{label}
    </li>)}
   </ul>
   {end-start+1>blockSize&&<div className="flex items-center justify-between text-xs">
    <button type="button" className="rounded border px-3 py-2 disabled:opacity-40" disabled={first===start} onClick={()=>onPosition(offset-blockSize)}>Önceki</button>
    <span aria-live="polite">Sayfa {first}–{last}</span>
    <button type="button" className="rounded border px-3 py-2 disabled:opacity-40" disabled={last===end} onClick={()=>onPosition(offset+blockSize)}>Sonraki</button>
   </div>}
   <div role="group" aria-label={student.name+' sayfa durumları'} className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-1.5 rounded-lg bg-slate-100 p-2">
    {pageWindow(bands,first,last).map((color,i)=>{
     const [css,name,label,sign]=styles[color];
     const title='Sayfa '+(first+i)+' · '+label+' ('+name+')';
     return <span key={first+i} role="img" aria-label={title} title={title}
      className={'flex min-h-10 items-center justify-center gap-1 rounded-md text-xs font-semibold tabular-nums '+css}>
      {first+i}<span aria-hidden="true">{sign}</span>
     </span>;
    })}
   </div>
  </div>}
 </details>;
}
