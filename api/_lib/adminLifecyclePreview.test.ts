import {beforeEach,describe,expect,it,vi} from 'vitest';
const {actor,rpc,preview,guard}=vi.hoisted(()=>({actor:vi.fn(),rpc:vi.fn(),preview:vi.fn(),guard:vi.fn()}));
vi.mock('./supabase.js',async original=>{const actual=await original<typeof import('./supabase.js')>();return {...actual,getSupabaseServerClient:()=>({rpc})};});
vi.mock('./supabaseActor.js',async original=>{const actual=await original<typeof import('./supabaseActor.js')>();return {...actual,requireSupabaseActor:actor};});
vi.mock('./teacherSchoolAccess.js',()=>({isTeacherSchoolAccessPreviewEnabled:preview,readEffectiveTeacherSchoolAccess:vi.fn()}));
vi.mock('./firstLoginGuard.js',()=>({requireCompletedPasswordChange:guard}));
import {verifyPbkdf2Password} from './authCrypto';
import handler from '../data.js';
const H='HIGH_SCHOOL',requestId='12345678-1234-4234-8234-123456789012';
const session={id:'admin',organizationId:'org',role:'ADMIN'};
const p={requestId,entityId:'pupil',expectedVersion:'a'.repeat(64),operation:'RESET_STUDENT_PASSWORD'};
const snapshot={educationLevel:H,kind:'STUDENTS',allowedLevels:[H],entryCount:0,entries:[],destinationCount:0,destinations:[]};
beforeEach(()=>{vi.resetAllMocks();vi.stubEnv('TEACHER_SCHOOL_PORTAL_PREVIEW','1');vi.stubEnv('AUTH_SESSION_SECRET','unit-test-secret');preview.mockReturnValue(true);guard.mockResolvedValue(session.id);actor.mockResolvedValue(session);rpc.mockResolvedValue({data:snapshot,error:null});return()=>vi.unstubAllEnvs();});
async function call(action:string,data:unknown,educationLevel:unknown=H){const res={status:vi.fn(),json:vi.fn(),setHeader:vi.fn()};res.status.mockReturnValue(res);res.json.mockReturnValue(res);await handler({method:'POST',body:{action,data,educationLevel,userId:'forged',organizationId:'forged'}},res);return res;}
describe('admin lifecycle API',()=>{
 it('reads only the authenticated admin scope',async()=>{expect((await call('admin-lifecycle-directory',{kind:'STUDENTS'})).status).toHaveBeenCalledWith(200);expect(rpc).toHaveBeenCalledExactlyOnceWith('education_admin_lifecycle_directory',{o:'org',a:'admin',l:H,p_kind:'STUDENTS'});});
 it('blocks disabled, malformed, and non-admin requests',async()=>{preview.mockReturnValueOnce(false);expect((await call('admin-lifecycle-directory',{kind:'STUDENTS'})).status).toHaveBeenCalledWith(404);actor.mockResolvedValueOnce({...session,role:'TEACHER'});expect((await call('admin-lifecycle-mutate',p)).status).toHaveBeenCalledWith(403);expect((await call('admin-lifecycle-mutate',{...p,temporaryPassword:'12345'})).status).toHaveBeenCalledWith(400);expect(rpc).not.toHaveBeenCalled();});
 it.each(['RESET_STUDENT_PASSWORD','RESET_TEACHER_PASSWORD'])('delivers %s once after confirmed success',async operation=>{
  const input={...p,operation};
  const receipt={educationLevel:H,requestId,operation,entityId:p.entityId,newStudentId:null};
  rpc.mockResolvedValueOnce({data:{...receipt,replayed:false},error:null})
     .mockResolvedValueOnce({data:{...receipt,replayed:true},error:null});
  const first=await call('admin-lifecycle-mutate',input);
  expect(first.status).toHaveBeenCalledWith(200);
  expect(first.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
  const issued=first.json.mock.calls[0][0].data.temporaryPassword;
  const args=rpc.mock.calls[0][1].p;
  expect(typeof issued==='string'&&issued.length===24).toBe(true);
  expect(verifyPbkdf2Password(issued,args.passwordHash)).toBe(true);
  expect(JSON.stringify(args).includes(issued)).toBe(false);
  const retry=await call('admin-lifecycle-mutate',input);
  expect(retry.json).toHaveBeenCalledWith({success:true,data:{...receipt,replayed:true}});
  const repeated=rpc.mock.calls[1][1].p;
  expect(repeated.credentialFingerprint===args.credentialFingerprint).toBe(true);
  expect(verifyPbkdf2Password(issued,repeated.passwordHash)).toBe(false);
 });
 it('withholds the password on denied, conflicting or invalid receipts',async()=>{
  for(const [reply,status] of [
   [{error:{code:'42501'}},403],[{error:{code:'PT409'}},409],
   [{data:{...p,educationLevel:H,newStudentId:null,replayed:false,entityId:'wrong'}},502],
   [{data:{...p,educationLevel:H,newStudentId:null}},502],
  ] as const){
   rpc.mockResolvedValueOnce(reply);
   const res=await call('admin-lifecycle-mutate',p);
   expect(res.status).toHaveBeenCalledWith(status);
   expect(Object.keys(res.json.mock.calls[0][0]).sort()).toEqual(['error','success']);
  }
 });
 it('rejects even strong client-selected reset passwords and preserves reactivation',async()=>{
  const temporaryPassword='Aa2!'+crypto.randomUUID();
  const denied=await call('admin-lifecycle-mutate',{...p,temporaryPassword});
  expect(denied.status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
  const operation='REACTIVATE_TEACHER';
  rpc.mockResolvedValueOnce({data:{...p,operation,educationLevel:H,newStudentId:null,replayed:false}});
  const res=await call('admin-lifecycle-mutate',{...p,operation,temporaryPassword});
  expect(res.status).toHaveBeenCalledWith(200);
  expect(verifyPbkdf2Password(temporaryPassword,rpc.mock.calls[0][1].p.passwordHash)).toBe(true);
  expect(res.json.mock.calls[0][0].data).not.toHaveProperty('temporaryPassword');
 });
});
