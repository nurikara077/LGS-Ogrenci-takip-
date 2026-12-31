import {pageWindow,matrixWindow,pageDistribution} from '../components/teacher/StudentBookPages';
import {describe,expect,it} from 'vitest';
import {filterBooks,emptyBookFilters,catalogueProgress,parseResourcePreviewInput,parseResourceList,parseResourceDetail,assignedPageProgress,resourcePagePercent} from '../utils/teacherSchoolResources';
const H='HIGH_SCHOOL' as const;
const book={id:'book',name:'Book',publisher:null,subjectName:'Math',gradeLevel:9,totalPages:240,startPage:1,endPage:240,studentCount:1,classCount:0};
const list={educationLevel:H,resourceCount:1,resources:[book]};
const student={id:'s',name:'Pupil',className:null,source:'STUDENT',startPage:1,endPage:40,completedPages:20,assignedCompletedPages:20,completedTests:1,homeworkCount:2,completedHomework:1,questions:12,minutes:15};
const detail={educationLevel:H,resourceId:book.id,studentCount:1,classCount:0,topicCount:1,testCount:1,questionCount:12,classes:[],
 topics:[{id:'topic',name:'Unit',unitName:null,startPage:1,endPage:40}],
 tests:[{id:'test',topicName:'Unit',unitName:null,number:1,questions:12,startPage:null,endPage:null}],students:[student]};
describe('scoped teacher library contracts',()=>{
 it('reads assigned resources, unpublished page boundaries and exact published question totals',()=>{
  expect(parseResourcePreviewInput({resourceId:null})).toEqual({resourceId:null});
  expect(parseResourceList(list,H)).toEqual(list);
  expect(parseResourceDetail(detail,H,book.id)).toEqual(detail);
 });
 it('rejects forged request identity and cross-grade or cross-level records',()=>{
  expect(()=>parseResourcePreviewInput({resourceId:'book',actorId:'fake'})).toThrow();
  expect(()=>parseResourceList(list,'MIDDLE_SCHOOL')).toThrow();
  expect(()=>parseResourceList({...list,resources:[{...book,gradeLevel:8}]},H)).toThrow();
  expect(()=>parseResourceDetail(detail,H,'another')).toThrow();
 });
 it('rejects inconsistent detail, missing rows, duplicate students and invalid totals',()=>{
  for(const bad of [{...detail,studentCount:2},{...detail,questionCount:11},{...detail,students:[{...student,completedTests:2}]},
   {...detail,students:[{...student,assignedCompletedPages:21}]},{...detail,students:[student,student],studentCount:2}])expect(()=>parseResourceDetail(bad,H,book.id)).toThrow();
 });
 it('isolates sorted page bands and fills gaps with white',()=>{
  const pageColors=[{start:1,end:2,color:'GREEN'},{start:3,end:3,color:'BLUE'},
   {start:4,end:4,color:'RED'},{start:6,end:8,color:'YELLOW'}];
  const raw={...detail,studentCount:2,students:[{...student,pageColors},{...student,id:'other',pageColors:[]}]};
  const [first,other]=parseResourceDetail(raw,H,book.id).students;
  expect(pageWindow(first.pageColors!,2,6)).toEqual(['GREEN','BLUE','RED','WHITE','YELLOW']);
  expect(pageWindow(other.pageColors!,2,6)).toEqual(Array(5).fill('WHITE'));
  expect(pageWindow([{start:99,end:102,color:'RED'}],101,103)).toEqual(['RED','RED','WHITE']);
 });
 it('rejects overlapping, inverted, unknown or out-of-assignment page colors',()=>{
  const band={start:3,end:5,color:'BLUE'};
  for(const pageColors of [[band,band],[{...band,start:7}],[{...band,color:'OTHER'}],[{...band,start:0}],[{...band,end:41}]]){
   expect(()=>parseResourceDetail({...detail,students:[{...student,pageColors}]},H,book.id)).toThrow();
  }
 });
 it('shows assigned progress independently of the full book',()=>{
  expect(assignedPageProgress(student)).toEqual({completed:20,total:40,percent:50});
  expect(assignedPageProgress({...student,startPage:3,endPage:20,assignedCompletedPages:5})).toEqual({completed:5,total:18,percent:27.8});
  expect(assignedPageProgress({...student,startPage:8,endPage:8,assignedCompletedPages:1}).percent).toBe(100);
  expect(assignedPageProgress({...student,startPage:null}).percent).toBeNull();
  expect(assignedPageProgress({...student,assignedCompletedPages:0}).percent).toBe(0);
 });
 it('keeps the progress denominator equal to whole book length',()=>{
  expect(resourcePagePercent(20,240)).toBe(8.3);
  expect(resourcePagePercent(0,240)).toBe(0);
  expect(resourcePagePercent(20,null)).toBeNull();
 });
});

it('185 keeps inclusive non-one book bounds and clamps old offsets',()=>{
 expect(matrixWindow(7,7)).toEqual({first:7,last:7,offset:0});
 expect(matrixWindow(11,110,100)).toEqual({first:11,last:110,offset:0});
 expect(matrixWindow(11,111,300)).toEqual({first:111,last:111,offset:100});
 expect(matrixWindow(0,19)).toBeNull();
 expect(matrixWindow(19,18)).toBeNull();
 expect(matrixWindow(null,19)).toBeNull();
});

it('186 counts all book pages across windows and rejects overlapping intervals',()=>{
 const ranges=[{start:95,end:104,state:'DONE' as const},{start:106,end:107,state:'MISSED' as const}];
 const result=pageDistribution(ranges,5,108,105,108);
 expect(result.counts).toEqual({DONE:10,MISSED:2,ASSIGNED:0,FREE:92});
 expect(result.cells).toEqual(['FREE','MISSED','MISSED','FREE']);
 const read=(pageStates:unknown)=>parseResourceList({...list,resources:[{...book,pageStates}]},H);
 expect(read([]).resources[0].pageStates).toEqual([]);
 expect(()=>read([...ranges,ranges[1]])).toThrow();
 expect(()=>read([{start:1,end:241,state:'DONE'}])).toThrow();
 expect(()=>read([{start:1,end:3,state:'BAD'}])).toThrow();
});

it('187 counts only fully solved units and topics and validates catalogue data',()=>{
 const row={id:'one',name:'A',unitId:'u',unitName:'Unit',total:2,completed:2};
 const topics=[row,{...row,id:'two',completed:1},{...row,id:'three',unitId:null,unitName:null}];
 const read=(catalogueTopics:unknown)=>parseResourceList({...list,resources:[{...book,catalogueTopics}]},H).resources[0];
 expect(catalogueProgress(read(topics).catalogueTopics!)).toEqual({units:1,completedUnits:0,topics:3,completedTopics:2,tests:6,solved:5});
 expect(read([]).catalogueTopics).toEqual([]);
 expect(()=>read([row,row])).toThrow();
 expect(()=>read([{...row,completed:3}])).toThrow();
 expect(()=>read([{...row,total:0,completed:0}])).toThrow();
});

it('188 checks test identity, counts, approval and delivery totals',()=>{
 const result={correct:7,incorrect:2,blank:1,approval:'VERIFIED'};
 const test={id:'t',number:1,questions:10,result};
 const read=(tests:unknown[],completed=1)=>parseResourceList({...list,resources:[{...book,catalogueTopics:[
  {id:'q',name:'Q',unitId:null,unitName:null,total:tests.length,completed,tests}
 ]}]},H);
 expect(read([test]).resources[0].catalogueTopics?.[0].tests?.[0].result).toEqual(result);
 expect(()=>read([test,test],2)).toThrow();
 expect(()=>read([test],0)).toThrow();
 for(const invalid of [{blank:0},{incorrect:-1,blank:4},{correct:0,incorrect:0,blank:10},{approval:'OTHER'}])
  expect(()=>read([{...test,result:{...result,...invalid}}])).toThrow();
});

it('189 handles Turkish search and keeps unavailable progress distinct from zero',()=>{
 const books=[{...book,name:'Işık',publisher:'İz',assignedPages:10,finishedPages:0},{...book,id:'2',assignedPages:null,finishedPages:null}];
 const ids=(f:Partial<typeof emptyBookFilters>)=>filterBooks(books,{...emptyBookFilters,...f}).map(b=>b.id);
 expect(ids({query:' ışık ',publisher:'İz',subject:'Math',grade:'9',progress:'start'})).toEqual(['book']);
 expect(ids({query:'iz'})).toEqual(['book']);
 expect(ids({progress:'unknown'})).toEqual(['2']);
 expect(ids({publisher:'Yayınevi belirtilmemiş'})).toEqual(['2']);
 expect(ids({grade:'10'})).toEqual([]);
 expect(ids({})).toEqual(['book','2']);
});
