export const EXAM_REVIEW_PAGE_SIZE=25;
export const EXAM_CANDIDATE_PAGE_SIZE=25;
export type ExamReviewGroup='matched'|'unmatched'|'excluded';
export type ExamReviewFilter='all'|ExamReviewGroup;
type RowState={matchedStudentId?:string;excluded?:boolean};

export function paginateExamItems<T>(items:readonly T[],requestedPage:number,size=EXAM_REVIEW_PAGE_SIZE){
 const pageCount=Math.max(1,Math.ceil(items.length/size));
 const page=Math.min(Math.max(0,Number.isFinite(requestedPage)?Math.floor(requestedPage):0),pageCount-1);
 const start=page*size,end=Math.min(start+size,items.length);
 return {items:items.slice(start,end),page,pageCount,total:items.length,start:items.length?start+1:0,end};
}

export function examReviewPage<T extends RowState>(rows:readonly T[],filter:ExamReviewFilter,page:number,grouped=false){
 const groups:{[K in ExamReviewGroup]:{row:T;rowIndex:number;group:ExamReviewGroup}[]}={matched:[],unmatched:[],excluded:[]};
 const indexed=rows.map((row,rowIndex)=>{
  const group:ExamReviewGroup=row.excluded?'excluded':row.matchedStudentId?'matched':'unmatched';
  const item={row,rowIndex,group};groups[group].push(item);return item;
 });
 const visible=filter!=='all'?groups[filter]:grouped?[...groups.matched,...groups.unmatched,...groups.excluded]:indexed;
 return {...paginateExamItems(visible,page),counts:{matched:groups.matched.length,unmatched:groups.unmatched.length,excluded:groups.excluded.length}};
}

const normalize=(s:string)=>s.normalize('NFC').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ı/g,'i').trim();
export function searchExamCandidates<T extends {label:string}>(students:readonly T[],query:string,page:number){
 const words=normalize(query).split(/\s+/).filter(Boolean);
 const matches=words.length?students.filter(s=>{const label=normalize(s.label);return words.every(w=>label.includes(w));}):students;
 return paginateExamItems(matches,page,EXAM_CANDIDATE_PAGE_SIZE);
}
