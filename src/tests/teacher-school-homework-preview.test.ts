import {afterEach,describe,expect,it,vi} from 'vitest';
import {parseHomeworkSnapshot,parseCreateHomeworkInput,parseApprovalInput,parseHomeworkMutation} from '../utils/teacherSchoolHomework';
import {fetchSchoolHomework,createSchoolHomework,approveSchoolHomework} from '../components/teacher/TeacherSchoolHomeworkPreview';
const H='HIGH_SCHOOL' as const,M='MIDDLE_SCHOOL' as const;
const input={requestId:'12345678-1234-4234-8234-123456789012',studentId:'s',teacherId:'t',subjectId:'sub',taskType:'FREE_TASK' as const,
  title:'Review',taskDate:'2026-12-16',dueDate:'2026-12-18',targetQuestions:null,targetMinutes:null};
const task={id:'task',studentId:'s',studentName:'Student',subjectName:'Subject',resourceName:null,title:'Review',taskType:'FREE_TASK',
  taskDate:'2026-12-16',dueDate:'2026-12-18',status:'COMPLETED',verificationStatus:'PENDING',isCompleted:true,canApprove:true,
  targetQuestions:null,targetMinutes:null,startPage:null,endPage:null};
const snapshot={educationLevel:H,taskCount:1,activeCount:0,overdueCount:0,pendingCount:1,targetCount:1,tasks:[task],
  targets:[{studentId:'s',studentName:'Student',teacherId:'t',subjectId:'sub',subjectName:'Subject'}]};
afterEach(()=>vi.unstubAllGlobals());
describe('scoped homework payloads',()=>{
  it('accepts the requested level only',()=>{
    expect(parseHomeworkSnapshot(snapshot,H)).toEqual(snapshot);
    expect(()=>parseHomeworkSnapshot(snapshot,M)).toThrow();
  });
  it('rejects invalid counts, duplicate rows, incomplete approvals and rejected test approvals',()=>{
    for(const bad of [
      {...snapshot,pendingCount:2},{...snapshot,taskCount:2},
      {...snapshot,taskCount:2,tasks:[task,task]},
      {...snapshot,tasks:[{...task,isCompleted:false}]},
      {...snapshot,tasks:[{...task,taskType:'TEST_TARGET',verificationStatus:'REJECTED'}]},
      {...snapshot,tasks:[{...task,dueDate:'2026-12-15'}]},
    ])expect(()=>parseHomeworkSnapshot(bad,H)).toThrow();
  });
  it('accepts server-verified completed resource and test approval options',()=>{
    expect(parseHomeworkSnapshot({...snapshot,tasks:[{...task,taskType:'PAGE_TARGET',resourceName:'Book'}]},H).tasks[0].canApprove).toBe(true);
    expect(parseHomeworkSnapshot({...snapshot,tasks:[{...task,taskType:'TEST_TARGET',resourceName:'Book'}]},H).tasks[0].canApprove).toBe(true);
  });
  it('accepts free, question and duration inputs with explicit limits',()=>{
    expect(parseCreateHomeworkInput(input)).toEqual(input);
    expect(parseCreateHomeworkInput({...input,taskType:'QUESTION_TARGET',title:null,targetQuestions:20}).targetQuestions).toBe(20);
    expect(parseCreateHomeworkInput({...input,taskType:'DURATION_TARGET',targetMinutes:30}).targetMinutes).toBe(30);
    for(const bad of [{...input,title:' '},{...input,taskType:'PAGE_TARGET'},{...input,resourceId:'forged'},
      {...input,taskDate:'2026-02-30'},{...input,dueDate:'2026-12-15'},{...input,taskType:'QUESTION_TARGET',targetQuestions:0},
      {...input,taskType:'DURATION_TARGET',targetMinutes:1441},{...input,requestId:'bad'}]){
      expect(()=>parseCreateHomeworkInput(bad)).toThrow();
    }
  });
  it('allows only the real approval and undo transitions',()=>{
    expect(parseApprovalInput({taskId:'t',expected:'PENDING',approved:true})).toEqual({taskId:'t',expected:'PENDING',approved:true});
    expect(parseApprovalInput({taskId:'t',expected:'VERIFIED',approved:false})).toEqual({taskId:'t',expected:'VERIFIED',approved:false});
    expect(()=>parseApprovalInput({taskId:'t',expected:'PENDING',approved:false})).toThrow();
    expect(()=>parseApprovalInput({taskId:'t',expected:'VERIFIED',approved:true})).toThrow();
    expect(()=>parseHomeworkMutation({educationLevel:M,id:'t',verificationStatus:'VERIFIED'},H,'t','VERIFIED')).toThrow();
  });
  it('sends only the selected level and uses the same retry ID for creation',async()=>{
    const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({success:true,data:{educationLevel:H,id:'task-portal-'+input.requestId,replayed:false}})});
    vi.stubGlobal('fetch',fetch);
    await createSchoolHomework(H,input,new AbortController().signal);
    expect(fetch).toHaveBeenCalledWith('/api/data',expect.objectContaining({cache:'no-store',credentials:'same-origin',body:JSON.stringify({action:'teacher-school-homework-create',educationLevel:H,data:input})}));
  });
  it('rejects a revoked read or wrong-level mutation result',async()=>{
    const fetch=vi.fn().mockResolvedValueOnce({ok:false,status:403}).mockResolvedValueOnce({ok:true,json:async()=>({success:true,data:{educationLevel:M,id:'task',verificationStatus:'VERIFIED'}})});
    vi.stubGlobal('fetch',fetch);
    await expect(fetchSchoolHomework(H,new AbortController().signal)).rejects.toThrow();
    await expect(approveSchoolHomework(H,{taskId:'task',expected:'PENDING',approved:true},new AbortController().signal)).rejects.toThrow();
  });
});

describe('074 teacher evidence',()=>{
  const prior={...input,priorWork:true,dueDate:input.taskDate,resourceId:null,startPage:null,endPage:null};
  it('allows a scoped pending row to be approved without submission',()=>{
    const pending={...task,status:'PLANNED',isCompleted:false};
    expect(parseHomeworkSnapshot({...snapshot,pendingCount:0,tasks:[pending]},H).tasks[0].canApprove).toBe(true);
    expect(()=>parseHomeworkSnapshot({...snapshot,tasks:[{...pending,verificationStatus:'REJECTED'}]},H)).toThrow();
  });
  it('accepts a dated description or a bounded book interval',()=>{
    expect(parseCreateHomeworkInput(prior)).toEqual(prior);
    const book={...prior,resourceId:'b',title:null,startPage:3,endPage:7};
    expect(parseCreateHomeworkInput(book)).toEqual(book);
  });
  it.each([{title:null},{endPage:1},{resourceId:'b',startPage:8,endPage:4},
    {targetQuestions:10},{taskDate:'2099-01-01',dueDate:'2099-01-01'},{verifiedBy:'other'}])('rejects invalid prior work %o',extra=>{
    expect(()=>parseCreateHomeworkInput({...prior,...extra})).toThrow();
  });
});
