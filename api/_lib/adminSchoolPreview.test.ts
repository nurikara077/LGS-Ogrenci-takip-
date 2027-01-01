import {beforeEach,describe,expect,it,vi} from 'vitest';
const {from,actor,rpc,preview,guard}=vi.hoisted(()=>({from:vi.fn(),actor:vi.fn(),rpc:vi.fn(),preview:vi.fn(),guard:vi.fn()}));
vi.mock('./supabase.js',async original=>{const actual=await original<typeof import('./supabase.js')>();return {...actual,getSupabaseServerClient:()=>({rpc,from})};});
vi.mock('./supabaseActor.js',async original=>{const actual=await original<typeof import('./supabaseActor.js')>();return {...actual,requireSupabaseActor:actor};});
vi.mock('./teacherSchoolAccess.js',()=>({isTeacherSchoolAccessPreviewEnabled:preview,readEffectiveTeacherSchoolAccess:vi.fn()}));
vi.mock('./firstLoginGuard.js',()=>({requireCompletedPasswordChange:guard}));
import {hashPbkdf2Password,issueInitialCredential} from './authCrypto';
import handler from '../data.js';
const H='HIGH_SCHOOL',M='MIDDLE_SCHOOL',session={id:'real-admin',organizationId:'real-org',role:'ADMIN'},requestId='12345678-1234-4234-8234-123456789012';
const mutation={requestId,operation:'SET_BRANCH',teacherUserId:'teacher',expectedProfileId:null,expectedBranchId:null,branchId:'subject'};
const model={educationLevel:H,kind:'TEACHERS',allowedLevels:[M,H],teachers:[],teacherCount:0,classes:[],classCount:0,students:[],studentCount:0,subjects:[],subjectCount:0,resources:[],resourceCount:0};
const flag='TEACHER_SCHOOL_PORTAL_PREVIEW';
beforeEach(()=>{vi.resetAllMocks();const old=process.env[flag];process.env[flag]='1';preview.mockReturnValue(true);guard.mockResolvedValue(session.id);actor.mockResolvedValue(session);rpc.mockResolvedValue({data:model,error:null});return()=>{if(old===undefined)delete process.env[flag];else process.env[flag]=old;};});
function response(){const res={status:vi.fn(),json:vi.fn(),setHeader:vi.fn()};res.status.mockReturnValue(res);res.json.mockReturnValue(res);return res;}
async function call(action:string,data?:unknown,educationLevel:unknown=H){const res=response();await handler({method:'POST',body:{action,data,educationLevel,userId:'forged',organizationId:'forged'}},res);return res;}
describe('retired password summary',()=>{
 const action='admin-retired-password-count';
 function page(rows:unknown[],count=rows.length){
  const q={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),in:vi.fn().mockReturnThis(),
    order:vi.fn().mockReturnThis(),limit:vi.fn().mockReturnThis(),gt:vi.fn().mockReturnThis(),data:rows,count,error:null};
  from.mockReturnValueOnce(q);
  return q;
 }
 const member=(id:string,role='STUDENT')=>({id,role,organization_id:session.organizationId,is_active:true});
 it('returns a number only, including zero after recovery, without modifying personal credentials',async()=>{
  rpc.mockResolvedValue({data:{allowedLevels:[M,H]},error:null});
  const old=hashPbkdf2Password('12345');
  const personal=issueInitialCredential();
  for(const expected of [2,0]){
   const users=page([member('s'),member('t','TEACHER'),member('own'),member('missing')]);
   const hash=expected?old:issueInitialCredential().passwordHash;
   const creds=page([{user_id:'s',password_hash:hash},{user_id:'t',password_hash:hash},{user_id:'own',password_hash:personal.passwordHash}]);
   const result=await call(action);
   expect(result.status).toHaveBeenCalledWith(200);
   expect(result.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
   expect(result.json).toHaveBeenCalledWith({success:true,data:{count:expected}});
   expect(users.eq).toHaveBeenCalledWith('organization_id',session.organizationId);
   expect(users.eq).toHaveBeenCalledWith('is_active',true);
   expect(users.in).toHaveBeenCalledWith('role',['STUDENT','TEACHER']);
   expect(creds.in).toHaveBeenCalledWith('user_id',['s','t','own','missing']);
  }
 });
 it('refuses non-admin users, limited access and caller-selected accounts',async()=>{
  for(const role of ['STUDENT','TEACHER']){
   actor.mockResolvedValueOnce({...session,role});
   expect((await call(action)).status).toHaveBeenCalledWith(403);
  }
  rpc.mockResolvedValueOnce({data:{allowedLevels:[H]},error:null});
  expect((await call(action)).status).toHaveBeenCalledWith(403);
  expect((await call(action,{organizationId:'other'})).status).toHaveBeenCalledWith(400);
  expect(from).not.toHaveBeenCalled();
 });
 it('rejects inconsistent scopes or incomplete reads rather than showing a false zero',async()=>{
  rpc.mockResolvedValue({data:{allowedLevels:[M,H]},error:null});
  for(const row of [{...member('s'),organization_id:'foreign'},{...member('s'),is_active:false},member('a','ADMIN')]){
   page([row]);
   expect((await call(action)).status).toHaveBeenCalledWith(502);
  }
  page([member('s')]);page([],1);
  expect((await call(action)).status).toHaveBeenCalledWith(502);
 });
 it('continues past a full page and handles accounts without credentials',async()=>{
  rpc.mockResolvedValueOnce({data:{allowedLevels:[M,H]},error:null});
  page(Array.from({length:50},(_,i)=>member(String(i+100))));page([]);
  const last=page([member('150')]);page([{user_id:'150',password_hash:hashPbkdf2Password('12345')}]);
  expect((await call(action)).json).toHaveBeenCalledWith({success:true,data:{count:1}});
  expect(last.gt).toHaveBeenCalledWith('id','149');
 });
});

describe('admin school preview endpoints',()=>{
 it('uses session admin and selected directory level, no-store and preview gate',async()=>{
  const result=await call('admin-school-directory',{kind:'TEACHERS'});expect(result.status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_admin_school_directory',{o:session.organizationId,a:session.id,l:H,p_kind:'TEACHERS'});
  expect(result.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
  preview.mockReturnValueOnce(false);expect((await call('admin-school-directory',{kind:'TEACHERS'})).status).toHaveBeenCalledWith(404);
  expect((await call('admin-school-directory',{kind:'TEACHERS'},'UNKNOWN')).status).toHaveBeenCalledWith(400);
 });
 it('requires role and rejects malformed input before database call',async()=>{
  actor.mockResolvedValueOnce({...session,role:'TEACHER'});expect((await call('admin-school-mutate',mutation)).status).toHaveBeenCalledWith(403);
  expect((await call('admin-school-mutate',{...mutation,organizationId:'forged'})).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
 });
 it('returns verified admin levels only and validates mutation response',async()=>{
  rpc.mockResolvedValueOnce({data:{allowedLevels:[M,H]},error:null});
  expect((await call('admin-school-management-access',undefined,null)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_admin_school_access',{o:session.organizationId,a:session.id});
  rpc.mockResolvedValueOnce({data:{educationLevel:H,requestId,operation:'SET_BRANCH',entityId:'p',changed:true,replayed:false},error:null});
  expect((await call('admin-school-mutate',mutation)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenLastCalledWith('education_admin_school_mutate',{o:session.organizationId,a:session.id,l:H,p:mutation});
 });
 it('denies revoked access, changed branch and wrong directory responses',async()=>{
  rpc.mockResolvedValueOnce({data:null,error:{code:'42501',message:'secret'}});
  expect((await call('admin-school-directory',{kind:'TEACHERS'})).status).toHaveBeenCalledWith(403);
  rpc.mockResolvedValueOnce({data:null,error:{code:'PT409',message:'secret'}});
  const stale=await call('admin-school-mutate',mutation);expect(stale.status).toHaveBeenCalledWith(409);expect(JSON.stringify(stale.json.mock.calls)).not.toContain('secret');
  rpc.mockResolvedValueOnce({data:{...model,educationLevel:M},error:null});
  expect((await call('admin-school-directory',{kind:'TEACHERS'})).status).toHaveBeenCalledWith(502);
 });
 it('blocks legacy relation writes while the school admin preview is active',async()=>{
  expect((await call('teacher-class-relation-create',{teacherId:'p',classId:'c',subjectId:'s'})).status).toHaveBeenCalledWith(403);
  expect((await call('teacher-student-relation-create',{teacherId:'p',studentId:'s'})).status).toHaveBeenCalledWith(403);
  expect(rpc).not.toHaveBeenCalled();
 });
});

describe('scoped teacher account and classes',()=>{
 it('hashes temporary passwords on the server and retries with stable fingerprint, never returns password',async()=>{
  const previous=process.env.AUTH_SESSION_SECRET;process.env.AUTH_SESSION_SECRET='synthetic-test-secret';
  try{
   const payload={requestId,operation:'CREATE_TEACHER',name:'Sample Teacher',email:'sample@example.invalid',temporaryPassword:'Example!Strong987'};
   rpc.mockResolvedValue({data:{requestId,operation:payload.operation,educationLevel:H,entityId:'new-user',changed:true,replayed:false},error:null});
   const result=await call('admin-school-mutate',payload);
   expect(result.status).toHaveBeenCalledWith(200);
   expect(JSON.stringify(result.json.mock.calls)).not.toContain(payload.temporaryPassword);
   const args=rpc.mock.calls[0][1];
   expect(rpc.mock.calls[0][0]).toBe('education_admin_school_record_mutate');
   expect(args.p.passwordHash).toMatch(/^pbkdf2\$/);
   expect(args.p.temporaryPassword).toBeUndefined();
   expect(args.p.credentialFingerprint).toMatch(/^[0-9a-f]{64}$/);
   await call('admin-school-mutate',payload);
   expect(rpc.mock.calls[1][1].p.credentialFingerprint).toBe(args.p.credentialFingerprint);
   expect(rpc.mock.calls[1][1].p.passwordHash).not.toBe(args.p.passwordHash);
  }finally{if(previous===undefined)delete process.env.AUTH_SESSION_SECRET;else process.env.AUTH_SESSION_SECRET=previous;}
 });
 it('rejects cross-level grade and maps denied global account closure',async()=>{
  const input={requestId,operation:'CREATE_CLASS',name:'8-A',gradeLevel:8,academicYear:'2026-2027'};
  expect((await call('admin-school-mutate',input)).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({data:null,error:{code:'42501',message:'internal'}});
  expect((await call('admin-school-mutate',{requestId,operation:'DEACTIVATE_TEACHER',teacherUserId:'t',expectedEmail:'teacher@example.invalid'})).status).toHaveBeenCalledWith(403);
 });
 it('blocks legacy class creation and password reset in preview',async()=>{
  expect((await call('supabase-class-create',{name:'9-A'})).status).toHaveBeenCalledWith(403);
  expect((await call('data-management-execute',{operation:'TEACHER_PASSWORD_RESET'})).status).toHaveBeenCalledWith(403);
  expect((await call('data-management-execute',{operation:'INSTITUTIONAL_RELATIONS_BY_TEACHER'})).status).toHaveBeenCalledWith(403);
  expect(rpc).not.toHaveBeenCalled();
 });
});

describe('scoped student management',()=>{
 it('uses the verified school directory and enforces student-only response shape',async()=>{
  const studentModel={...model,kind:'STUDENTS',students:[{id:'pupil',name:'Pupil',studentNumber:null,classId:null,className:null,gradeLevel:null,edit:{email:'pupil@example.invalid',phone:null,parentPhone:null,notes:null,version:'a'.repeat(64),singleSchool:true,canMove:true}}],studentCount:1};
  rpc.mockResolvedValueOnce({data:studentModel,error:null});
  expect((await call('admin-school-directory',{kind:'STUDENTS'})).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_admin_school_student_directory',{o:session.organizationId,a:session.id,l:H});
 });
 it('uses scoped mutation and hashes initial credential before sending to database',async()=>{
  const previous=process.env.AUTH_SESSION_SECRET;process.env.AUTH_SESSION_SECRET='synthetic-test-secret';
  try{
   const data={requestId,operation:'CREATE_STUDENT',name:'Pupil Sample',email:'pupil@example.invalid',temporaryPassword:'Example!Strong987',classId:null,studentNumber:null,phone:null,parentPhone:null,notes:null};
   rpc.mockResolvedValueOnce({data:{requestId,educationLevel:H,operation:data.operation,entityId:'student',changed:true,replayed:false},error:null});
   const result=await call('admin-school-mutate',data);
   expect(result.status).toHaveBeenCalledWith(200);
   expect(rpc.mock.calls[0][0]).toBe('education_admin_school_student_mutate');
   expect(rpc.mock.calls[0][1].p.temporaryPassword).toBeUndefined();
   expect(rpc.mock.calls[0][1].p.passwordHash).toMatch(/^pbkdf2\$/);
   expect(JSON.stringify(result.json.mock.calls)).not.toContain(data.temporaryPassword);
  }finally{if(previous===undefined)delete process.env.AUTH_SESSION_SECRET;else process.env.AUTH_SESSION_SECRET=previous;}
 });
 it('blocks old student profile and password operations with preview enabled',async()=>{
  expect((await call('supabase-student-profile-update',{studentId:'pupil',classId:'other'})).status).toHaveBeenCalledWith(403);
  expect((await call('data-management-execute',{operation:'STUDENT_PASSWORD_RESET'})).status).toHaveBeenCalledWith(403);
  expect((await call('data-management-execute',{operation:'STUDENT_DEACTIVATE'})).status).toHaveBeenCalledWith(403);
  expect(rpc).not.toHaveBeenCalled();
 });
});

describe('admin school resources',()=>{
 const version='a'.repeat(64);
 const book={requestId,operation:'CREATE_RESOURCE',name:'Book',publisher:null,gradeLevel:9,subjectId:'subject',totalPages:100,startPage:1,endPage:100};
 it('routes resource creation through the selected grade and school',async()=>{
  expect((await call('admin-school-mutate',book,M)).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({data:{educationLevel:H,requestId,operation:book.operation,entityId:'book',changed:true,replayed:false},error:null});
  expect((await call('admin-school-mutate',book)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_admin_school_resource_mutate',{o:session.organizationId,a:session.id,l:H,p:book});
 });
 it('reads selected resource details without accepting a caller organization',async()=>{
  const data={educationLevel:H,resourceId:'book',name:'Book',publisher:null,gradeLevel:9,subjectId:'subject',totalPages:100,startPage:1,endPage:100,version,units:[],unitCount:0,topics:[],topicCount:0,tests:[],testCount:0,targets:[],targetCount:0,assignments:[],assignmentCount:0};
  rpc.mockResolvedValueOnce({data,error:null});
  expect((await call('admin-school-resource-detail',{resourceId:'book'})).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_admin_school_resource_detail',{o:session.organizationId,a:session.id,l:H,p_resource:'book'});
  expect((await call('admin-school-resource-detail',{resourceId:'book',organizationId:'fake'})).status).toHaveBeenCalledWith(400);
 });
 it('blocks legacy resource writes and unscoped assignment cleanup',async()=>{
  expect((await call('supabase-resource-create',{name:'Book'})).status).toHaveBeenCalledWith(403);
  expect((await call('class-resource-assignment-create',{classId:'class',resourceId:'book'})).status).toHaveBeenCalledWith(403);
  expect((await call('student-resource-batch-create',{resourceId:'book'})).status).toHaveBeenCalledWith(403);
  expect((await call('data-management-execute',{operation:'STUDENT_RESOURCE_ASSIGNMENTS'})).status).toHaveBeenCalledWith(403);
  expect(rpc).not.toHaveBeenCalled();
 });
});

it('imports only validated, selected-school creation rows through one atomic RPC',async()=>{
 const row={requestId:'12345678-1234-4234-8234-123456789013',operation:'CREATE_RESOURCE',name:'New',publisher:null,gradeLevel:9,subjectId:'math',totalPages:100,startPage:1,endPage:100};
 const payload={requestId,operation:'IMPORT_RESOURCE_ROWS',rows:[row]};
 expect((await call('admin-school-mutate',payload,M)).status).toHaveBeenCalledWith(400);
 expect((await call('admin-school-mutate',{...payload,rows:[row,row]})).status).toHaveBeenCalledWith(400);
 expect(rpc).not.toHaveBeenCalled();
 rpc.mockResolvedValueOnce({data:{educationLevel:H,requestId,operation:payload.operation,entityId:requestId,changed:true,replayed:false},error:null});
 expect((await call('admin-school-mutate',payload,H)).status).toHaveBeenCalledWith(200);
 expect(rpc).toHaveBeenCalledExactlyOnceWith('education_admin_school_resource_import',{o:session.organizationId,a:session.id,l:H,p:payload});
});

it('202 reads only a session-scoped class, validates branch identity and strips extra fields',async()=>{
 const action='admin-school-class-detail';
 const data={educationLevel:H,classId:'b',students:[{id:'p',name:'Ada',number:'001',phone:'hidden'}],teachers:[],resources:[]};
 rpc.mockResolvedValue({data,error:null});
 const response=await call(action,{classId:'b'});
 expect(response.status).toHaveBeenCalledWith(200);
 expect(JSON.stringify(response.json.mock.calls)).not.toContain('hidden');
 expect(rpc).toHaveBeenCalledWith('education_admin_school_class_detail',{o:session.organizationId,a:session.id,l:H,p_class:'b'});
 expect((await call(action,{classId:'a'})).status).toHaveBeenCalledWith(502);
 expect((await call(action,{classId:'b',organizationId:'other'})).status).toHaveBeenCalledWith(400);
 rpc.mockResolvedValue({data:null,error:{code:'42501'}});
 expect((await call(action,{classId:'b'})).status).toHaveBeenCalledWith(403);
});

describe('admin report scope',()=>{
 const action='admin-report-scope';
 const access=(allowedLevels:string[])=>({data:{allowedLevels},error:null});
 const directory=(kind:string)=>({data:{...model,kind,allowedLevels:[H]},error:null});
 function taskPage(){
  const q={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),
   limit:vi.fn().mockReturnThis(),data:[{id:'task'}],error:null};
  from.mockReturnValue(q);
  return q;
 }
 it('rejects browser-chosen levels and malformed inputs',async()=>{
  expect((await call(action,true,H)).status).toHaveBeenCalledWith(400);
  expect((await call(action,{level:M},null)).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
 });
 it('stops before task lookup if access changes during the directory reads',async()=>{
  rpc.mockResolvedValueOnce(access([H])).mockResolvedValueOnce(directory('STUDENTS'))
   .mockResolvedValueOnce(directory('TEACHERS')).mockResolvedValueOnce(access([M]));
  expect((await call(action,true,null)).status).toHaveBeenCalledWith(403);
  expect(from).not.toHaveBeenCalled();
 });
 it('discards the entire response on revocation during task lookup',async()=>{
  rpc.mockResolvedValueOnce(access([H])).mockResolvedValueOnce(directory('STUDENTS'))
   .mockResolvedValueOnce(access([H])).mockResolvedValueOnce(access([]));
  taskPage();
  const result=await call(action,false,null);
  expect(result.status).toHaveBeenCalledWith(403);
  expect(JSON.stringify(result.json.mock.calls)).not.toContain('task');
 });
 it('uses server identity and returns only scoped identifiers',async()=>{
  rpc.mockResolvedValue(access([H])).mockResolvedValueOnce(access([H])).mockResolvedValueOnce(directory('STUDENTS'));
  const q=taskPage();
  const result=await call(action,false,null);
  expect(result.status).toHaveBeenCalledWith(200);
  expect(q.eq).toHaveBeenCalledWith('education_level',H);
  expect(q.eq).toHaveBeenCalledWith('organization_id',session.organizationId);
  expect(result.json).toHaveBeenCalledWith({success:true,data:{allowedLevels:[H],scopes:[
    {educationLevel:H,classes:[],teachers:[],students:[],tasks:['task']}
  ]}});
 });
});
