import {beforeEach,describe,expect,it,vi} from 'vitest';
const {actor,rpc,preview,guard}=vi.hoisted(()=>({actor:vi.fn(),rpc:vi.fn(),preview:vi.fn(),guard:vi.fn()}));
vi.mock('./supabase.js',async original=>{const actual=await original<typeof import('./supabase.js')>();return {...actual,getSupabaseServerClient:()=>({rpc})};});
vi.mock('./supabaseActor.js',async original=>{const actual=await original<typeof import('./supabaseActor.js')>();return {...actual,requireSupabaseActor:actor};});
vi.mock('./teacherSchoolAccess.js',()=>({isTeacherSchoolAccessPreviewEnabled:preview,readEffectiveTeacherSchoolAccess:vi.fn()}));
vi.mock('./firstLoginGuard.js',()=>({requireCompletedPasswordChange:guard}));
import handler from '../data.js';
const H='HIGH_SCHOOL',M='MIDDLE_SCHOOL';
const session={id:'actual-user',organizationId:'actual-org',role:'TEACHER'};
const requestId='12345678-1234-4234-8234-123456789012';
const announce={requestId,recipientCount:2,audience:'STUDENT',rosterToken:'a'.repeat(64),title:'Notice',message:'Test message'};
const snapshot={educationLevel:H,notificationCount:0,unreadCount:0,notifications:[]};
const flag='TEACHER_SCHOOL_PORTAL_PREVIEW';
beforeEach(()=>{vi.resetAllMocks();const old=process.env[flag];process.env[flag]='1';preview.mockReturnValue(true);guard.mockResolvedValue(session.id);actor.mockResolvedValue(session);rpc.mockResolvedValue({data:snapshot,error:null});return()=>{if(old===undefined)delete process.env[flag];else process.env[flag]=old;};});
function response(){const res={status:vi.fn(),json:vi.fn(),setHeader:vi.fn()};res.status.mockReturnValue(res);res.json.mockReturnValue(res);return res;}
async function call(action:string,data?:unknown,educationLevel:unknown=H){const res=response();await handler({method:'POST',body:{action,data,educationLevel,userId:'forged',organizationId:'forged'}},res);return res;}
describe('scoped notifications',()=>{
 it('authenticates from the session and requires a valid school in the opt-in preview',async()=>{
  expect((await call('school-notifications-list')).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_school_notifications_list',{o:session.organizationId,a:session.id,l:H});
  preview.mockReturnValueOnce(false);expect((await call('school-notifications-list')).status).toHaveBeenCalledWith(404);
  expect((await call('school-notifications-list',undefined,'UNKNOWN')).status).toHaveBeenCalledWith(400);
  expect((await call('school-notifications-list',{actorId:'forged'})).status).toHaveBeenCalledWith(400);
  expect(rpc).toHaveBeenCalledTimes(1);
 });
 it('marks only verified scoped rows and rejects wrong-level responses',async()=>{
  rpc.mockResolvedValueOnce({data:{educationLevel:H,updatedCount:1},error:null});
  expect((await call('school-notifications-mark',{notificationId:'n1'})).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_school_notifications_mark',{o:session.organizationId,a:session.id,l:H,p_id:'n1'});
  rpc.mockResolvedValueOnce({data:{educationLevel:M,updatedCount:1},error:null});
  expect((await call('school-notifications-mark',{notificationId:null})).status).toHaveBeenCalledWith(502);
 });
 it('denies student/teacher announcement sends before RPC and checks admin preview shape',async()=>{
  expect((await call('admin-school-announcement-send',announce)).status).toHaveBeenCalledWith(403);
  actor.mockResolvedValueOnce({...session,role:'STUDENT'});
  expect((await call('admin-school-announcement-preview',{audience:'TEACHER'})).status).toHaveBeenCalledWith(403);
  expect(rpc).not.toHaveBeenCalled();
  actor.mockResolvedValue({...session,role:'ADMIN'});
  rpc.mockResolvedValueOnce({data:{educationLevel:H,audience:'STUDENT',recipientCount:2,rosterToken:announce.rosterToken},error:null});
  expect((await call('admin-school-announcement-preview',{audience:'STUDENT'})).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_school_announcement_preview',{o:session.organizationId,a:session.id,l:H,p_role:'STUDENT'});
 });
 it('only sends the reviewed payload and sanitizes revoked or changed errors',async()=>{
  actor.mockResolvedValue({...session,role:'ADMIN'});
  rpc.mockResolvedValueOnce({data:{educationLevel:H,requestId,sentCount:2,replayed:false},error:null});
  expect((await call('admin-school-announcement-send',announce)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_school_announcement_send',{o:session.organizationId,a:session.id,l:H,p:announce});
  rpc.mockResolvedValueOnce({data:null,error:{code:'PT409',message:'secret'}});
  const stale=await call('admin-school-announcement-send',announce);expect(stale.status).toHaveBeenCalledWith(409);expect(JSON.stringify(stale.json.mock.calls)).not.toContain('secret');
  rpc.mockResolvedValueOnce({data:null,error:{code:'42501',message:'secret'}});
  expect((await call('admin-school-announcement-send',announce)).status).toHaveBeenCalledWith(403);
 });
});
