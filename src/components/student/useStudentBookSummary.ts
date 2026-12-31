import {useEffect,useMemo,useState} from 'react';
import {parseBookResults,studentPortalRequest,type StudentPortalBook,type StudentPortalSnapshot} from '../../utils/studentSchoolPortal';

function summarize(books:StudentPortalBook[]){
  let pages=0,done=0,finished=0;
  for(const book of books){
    const size=book.endPage-book.startPage+1;
    pages+=size;
    done+=book.completedPages;
    if(book.completedPages===size)finished++;
  }
  return {pages,done,finished};
}

type Summary=ReturnType<typeof summarize>;

// Snapshot and unfiltered search both order books by name and id.
// Page 12 starts at book 289, so verify the overlap before adding new rows.
async function remainingSummary(data:StudentPortalSnapshot,signal:AbortSignal){
  const books=[...data.resources];
  const seen=new Set(books.map(book=>book.id));
  for(let page=Math.floor(books.length/24);books.length<data.resourceCount;page++){
    const raw=await studentPortalRequest('student-book-search',data.educationLevel,{term:'',subject:null,page},signal);
    const result=parseBookResults(raw,data.userId,data.educationLevel,page);
    if(result.total!==data.resourceCount)throw Error('Book count changed');
    for(const [index,book] of result.resources.entries()){
      const previous=books[page*24+index];
      if(previous){
        if(previous.id!==book.id)throw Error('Book order changed');
        continue;
      }
      if(seen.has(book.id))throw Error('Duplicate book');
      seen.add(book.id);
      books.push(book);
    }
  }
  return summarize(books);
}

export function useStudentBookSummary(data:StudentPortalSnapshot|null){
  const [extra,setExtra]=useState<{source:StudentPortalSnapshot;summary:Summary|null}|null>(null);
  const complete=data&&data.resources.length===data.resourceCount;
  const local=useMemo(()=>complete?summarize(data.resources):null,[data,complete]);
  useEffect(()=>{
    setExtra(null);
    if(!data||complete)return;
    const controller=new AbortController();
    const finish=(summary:Summary|null)=>{
      if(!controller.signal.aborted)setExtra({source:data,summary});
    };
    void remainingSummary(data,controller.signal).then(finish,()=>finish(null));
    return ()=>controller.abort();
  },[data,complete]);
  const summary=local??(extra?.source===data?extra.summary:undefined);
  if(!data||!data.resourceCount)return 'Atanmış kaynak yok.';
  const count=data.resourceCount+' kitap';
  if(!summary)return count+(summary===null?' · İlerleme alınamadı. Yenile.':' · İlerleme yükleniyor…');
  const {pages,done,finished}=summary;
  const percent=done===pages?100:Math.min(99,Math.round(100*done/pages));
  return count+' · '+finished+' tamamlandı · '+done+'/'+pages+' sayfa (%'+percent+')';
}
