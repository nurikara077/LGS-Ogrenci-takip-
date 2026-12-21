import {pageWindow} from '../components/teacher/StudentBookPages';
import {describe,expect,it} from 'vitest';
import {parseResourcePreviewInput,parseResourceList,parseResourceDetail,assignedPageProgress,resourcePagePercent} from '../utils/teacherSchoolResources';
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
