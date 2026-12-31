import React from 'react';
import type {PageStateBand,PageBand,ResourceStudent,ResourceSummary} from '../../utils/teacherSchoolResources';

const states={
 ASSIGNED:['bg-blue-700 text-white','Atanmış','•'],
 DONE:['bg-emerald-700 text-white','Tamamlanmış','✓'],
 MISSED:['bg-red-700 text-white','Yapılmamış','!'],
 FREE:['bg-slate-200 text-slate-800','Atanmamış','–']
} as const;
type State=keyof typeof states;

// The server returns sorted, disjoint intervals. Count the entire book, render only this window.
export function pageDistribution(ranges:PageStateBand[],start:number,end:number,first:number,last:number){
 const counts={ASSIGNED:0,DONE:0,MISSED:0,FREE:end-start+1};
 const cells:State[]=Array(last-first+1).fill('FREE');
 for(const band of ranges){
  const lo=Math.max(start,band.start),hi=Math.min(end,band.end);
  if(hi<lo)continue;
  counts[band.state]+=hi-lo+1;
  counts.FREE-=hi-lo+1;
  if(lo<=last&&hi>=first)cells.fill(band.state,Math.max(0,lo-first),hi-first+1);
 }
 return {counts,cells};
}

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

type Bounds={startPage:number|null;endPage:number|null};
type Controls={position:number|undefined;onPosition:(offset:number|undefined)=>void};

export function matrixWindow(start:number|null,end:number|null,position=0){
 if(!start||!end||start<1||end<start||!Number.isSafeInteger(start)||!Number.isSafeInteger(end))return null;
 const offset=Math.min(Math.floor((end-start)/blockSize),Math.max(0,Math.floor(position/blockSize)))*blockSize;
 const first=start+offset;
 return {first,last:first+Math.min(blockSize-1,end-first),offset};
}

export function BookMatrix({book}:{key?:string;book:ResourceSummary}){
 const [position,setPosition]=React.useState<number|undefined>(undefined);
 return <StudentBookPages book={{startPage:book.bookStartPage??null,endPage:book.bookEndPage??null}}
  student={{name:book.name,startPage:book.startPage,endPage:book.endPage}}
  position={position} onPosition={setPosition} ranges={book.pageStates} numbersOnly/>;
}

export function StudentBookPages({student,book,position,onPosition,ranges,numbersOnly=false}:Controls & {
 student:Pick<ResourceStudent,'name'|'startPage'|'endPage'|'pageColors'>;book:Bounds;ranges?:PageStateBand[];numbersOnly?:boolean;
}){
 const {startPage:lo,endPage:hi,pageColors:bands}=student;
 const full=matrixWindow(book.startPage,book.endPage);
 const {startPage:start,endPage:end}=full?book:student;
 const visible=matrixWindow(start,end,position);
 if(!visible||!start||!end)return <p className="text-xs text-slate-600">Sayfa aralığı tanımlı değil.</p>;
 if(!numbersOnly&&!bands)return <p className="text-xs text-slate-600">Sayfa durumları alınamadı. Kaynakları yenileyin.</p>;
 const open=position!==undefined;
 const {first,last,offset}=visible;
 const distribution=open&&ranges?pageDistribution(ranges,start,end,first,last):null;
 const label=numbersOnly?'sayfa matrisi':'sayfa takibi';
 return <details className="border-t pt-2" open={open} onToggle={e=>{
   if(e.currentTarget.isConnected&&e.currentTarget.open!==open)onPosition(open?undefined:0);
  }}>
  <summary className="cursor-pointer text-sm font-semibold text-blue-900" aria-label={student.name+' '+label}>
   {numbersOnly?'Sayfa matrisi':'Sayfa takibi'} · {start}–{end}
  </summary>
  {open&&<div className="mt-3 space-y-3">
   {!full&&<p className="text-xs text-slate-600">Kitap sınırları eksik. Yalnızca atanan aralık gösteriliyor.</p>}
   {numbersOnly&&(distribution?<div className="space-y-2">
    <p className="text-sm font-semibold">Ödev durumları · {end-start+1} sayfa</p>
    <ul className="space-y-1 text-sm">
     {(Object.keys(states) as State[]).map(key=>{
      const [css,name,mark]=states[key];
      return <li key={key} className="flex items-center gap-2">
       <span aria-hidden="true" className={'grid h-5 w-5 shrink-0 place-items-center rounded font-bold '+css}>{mark}</span>
       <span>{name}</span><strong className="ml-auto tabular-nums">{distribution.counts[key]}</strong>
      </li>;
     })}
    </ul>
    <p className="text-xs leading-5 text-slate-600">Atanmış sayfalar henüz açık. Teslim veya onay tamamlanmış, ret veya gecikme yapılmamış sayılır. Her sayfa bir kez sayılır. Çalışma ilerlemesi ayrıdır.</p>
   </div>:<p className="text-xs text-slate-600">Ödev durumları alınamadı. Yalnızca sayfa numaraları gösteriliyor.</p>)}
   {!distribution&&full&&(lo!==start||hi!==end)&&<p className="text-xs text-slate-700">Gri hücreler atanan sayfa aralığının dışındadır.</p>}
   {!numbersOnly&&<><p className="text-xs leading-5 text-slate-600">Renkler ödev ve onay durumunu gösterir. İlerleme sayacı yalnızca çalışma kaydı bulunan sayfaları sayar.</p>
   <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-700">
    {Object.entries(styles).map(([color,[css,name,label,sign]])=><li key={color} className="flex items-center gap-1.5">
     <span className={'grid h-5 w-5 place-items-center rounded font-bold '+css} aria-hidden="true">{sign}</span>
     <span className="sr-only">{name} · </span>{label}
    </li>)}
   </ul></>}
   {end-start+1>blockSize&&<div className="flex flex-wrap items-center justify-between gap-2 text-sm">
    <button type="button" className="min-h-11 rounded border px-3 py-2 disabled:opacity-40" disabled={first===start} onClick={()=>onPosition(offset-blockSize)}>Önceki</button>
    <span aria-live="polite">Sayfa {first}–{last}</span>
    <button type="button" className="min-h-11 rounded border px-3 py-2 disabled:opacity-40" disabled={last===end} onClick={()=>onPosition(offset+blockSize)}>Sonraki</button>
   </div>}
   <div role="group" aria-label={student.name+(numbersOnly?' sayfa numaraları':' sayfa durumları')}
    className="grid gap-1.5 rounded-lg bg-slate-100 p-2"
    style={{gridTemplateColumns:'repeat(auto-fill,minmax(min(100%, '+Math.max(5,String(last).length+2)+'ch),1fr))'}}>
    {pageWindow(bands??[],first,last).map((color,i)=>{
     const page=first+i;
     if(distribution){
      const [style,text,mark]=states[distribution.cells[i]];
      const title='Sayfa '+page+' · '+text;
      return <span key={page} role="img" aria-label={title} title={title}
       className={'flex min-h-11 flex-col items-center justify-center rounded-md text-sm font-semibold leading-tight tabular-nums whitespace-nowrap '+style}>
       {page}<span aria-hidden="true">{mark}</span>
      </span>;
     }
     const outside=!(lo&&hi&&page>=lo&&page<=hi);
     const [css,name,status,sign]=styles[color];
     const title='Sayfa '+page+(outside?' · Atama dışında':numbersOnly?'':' · '+status+' ('+name+')');
     return <span key={page} role="img" aria-label={title} title={title}
      className={'flex min-h-11 flex-col items-center justify-center rounded-md text-sm font-semibold leading-tight tabular-nums whitespace-nowrap '+(outside?'bg-slate-200 text-slate-700':numbersOnly?'bg-white text-indigo-900':css)}>
      {page}{!numbersOnly&&!outside&&<span aria-hidden="true">{sign}</span>}
     </span>;
    })}
   </div>
  </div>}
 </details>;
}
