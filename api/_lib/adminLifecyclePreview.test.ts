import {beforeEach,describe,expect,it,vi} from 'vitest';
const {actor,rpc,preview,guard}=vi.hoisted(()=>({actor:vi.fn(),rpc:vi.fn(),preview:vi.fn(),guard:vi.fn()}));
vi.mock('./supabase.js',async original=>{const actual=await original<typeof import('./supabase.js')>();return {...actual,getSupabaseServerClient:()=>({rpc})};});
vi.mock('./supabaseActor.js',async original=>{const actual=await original<typeof import('./supabaseActor.js')>();return {...actual,requireSupabaseActor:actor};});
vi.mock('./teacherSchoolAccess.js',()=>({isTeacherSchoolAccessPreviewEnabled:preview,readEffectiveTeacherSchoolAccess:vi.fn()}));
vi.mock('./firstLoginGuard.js',()=>({requireCompletedPasswordChange:guard}));
import handler from '../data.js';
const H='HIGH_SCHOOL',requestId='12345678-1234-4234-8234-123456789012';
const session={id:'admin',organizationId:'org',role:'ADMIN'};
const p={requestId,entityId:'pupil',expectedVersion:'a'.repeat(64),operation:'RESET_STUDENT_PASSWORD',temporaryPassword:'Safe-Temporary77!'};
const snapshot={educationLevel:H,kind:'STUDENTS',allowedLevels:[H],entryCount:0,entries:[],destinationCount:0,destinations:[]};
beforeEach(()=>{vi.resetAllMocks();vi.stubEnv('TEACHER_SCHOOL_PORTAL_PREVIEW','1');vi.stubEnv('AUTH_SESSION_SECRET','unit-test-secret');preview.mockReturnValue(true);guard.mockResolvedValue(session.id);actor.mockResolvedValue(session);rpc.mockResolvedValue({data:snapshot,error:null});return()=>vi.unstubAllEnvs();});
async function call(action:string,data:unknown,educationLevel:unknown=H){const res={status:vi.fn(),json:vi.fn(),setHeader:vi.fn()};res.status.mockReturnValue(res);res.json.mockReturnValue(res);await handler({method:'POST',body:{action,data,educationLevel,userId:'forged',organizationId:'forged'}},res);return res;}
describe('admin lifecycle API',()=>{
 it('reads only the authenticated admin scope',async()=>{expect((await call('admin-lifecycle-directory',{kind:'STUDENTS'})).status).toHaveBeenCalledWith(200);expect(rpc).toHaveBeenCalledExactlyOnceWith('education_admin_lifecycle_directory',{o:'org',a:'admin',l:H,p_kind:'STUDENTS'});});
 it('blocks disabled, malformed, and non-admin requests',async()=>{preview.mockReturnValueOnce(false);expect((await call('admin-lifecycle-directory',{kind:'STUDENTS'})).status).toHaveBeenCalledWith(404);actor.mockResolvedValueOnce({...session,role:'TEACHER'});expect((await call('admin-lifecycle-mutate',p)).status).toHaveBeenCalledWith(403);expect((await call('admin-lifecycle-mutate',{...p,temporaryPassword:'12345'})).status).toHaveBeenCalledWith(400);expect(rpc).not.toHaveBeenCalled();});
 it('hashes temporary password on server; sends neither plaintext nor raw password in response',async()=>{rpc.mockResolvedValueOnce({data:{educationLevel:H,requestId,operation:p.operation,entityId:p.entityId,newStudentId:null,replayed:false},error:null});const res=await call('admin-lifecycle-mutate',p);expect(res.status).toHaveBeenCalledWith(200);const args=rpc.mock.calls[0][1].p;expect(args.passwordHash).toMatch(/^pbkdf2\$120000\$/);expect(args.credentialFingerprint).toMatch(/^[a-f0-9]{64}$/);expect(args).not.toHaveProperty('temporaryPassword');expect(JSON.stringify(res.json.mock.calls)).not.toContain(p.temporaryPassword);});
});
