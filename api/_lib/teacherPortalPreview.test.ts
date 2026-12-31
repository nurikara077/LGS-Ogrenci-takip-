import {beforeEach,describe,expect,it,vi} from 'vitest';
const {actor,rpc,preview,guard}=vi.hoisted(()=>({actor:vi.fn(),rpc:vi.fn(),preview:vi.fn(),guard:vi.fn()}));
vi.mock('./supabase.js',async original=>{
  const actual=await original<typeof import('./supabase.js')>();
  return {...actual,getSupabaseServerClient:()=>({rpc})};
});
vi.mock('./supabaseActor.js',async original=>{
  const actual=await original<typeof import('./supabaseActor.js')>();
  return {...actual,requireSupabaseActor:actor};
});
vi.mock('./teacherSchoolAccess.js',()=>({isTeacherSchoolAccessPreviewEnabled:preview,readEffectiveTeacherSchoolAccess:vi.fn()}));
vi.mock('./firstLoginGuard.js',()=>({requireCompletedPasswordChange:guard}));
import {isTeacherPortalPreviewEnabled,readTeacherPortalPreview} from './teacherPortalPreview.js';
import handler from '../data.js';
const M='MIDDLE_SCHOOL' as const,H='HIGH_SCHOOL' as const;
const data={access:{assignedLevels:[M,H],grantedLevels:[M,H],allowedLevels:[M,H],defaultLevel:M,status:'READY'},
 educationLevel:H,studentCount:0,students:[]};
const session={id:'authenticated-teacher',organizationId:'actual-org',role:'TEACHER'};
const flag='TEACHER_SCHOOL_PORTAL_PREVIEW';
let old:string|undefined;
beforeEach(()=>{
  vi.resetAllMocks();old=process.env[flag];process.env[flag]='1';
  preview.mockReturnValue(true);guard.mockResolvedValue(session.id);actor.mockResolvedValue(session);
  rpc.mockResolvedValue({data,error:null});
  return ()=>{if(old===undefined)delete process.env[flag];else process.env[flag]=old;};
});
function response(){const res={status:vi.fn(),json:vi.fn(),setHeader:vi.fn()};res.status.mockReturnValue(res);res.json.mockReturnValue(res);return res;}
describe('staging-only teacher student portal',()=>{
  it('requires both explicit server opt-in and validated preview deployment',()=>{
    expect(isTeacherPortalPreviewEnabled({[flag]:'1'})).toBe(true);
    expect(isTeacherPortalPreviewEnabled({})).toBe(false);
    preview.mockReturnValue(false);
    expect(isTeacherPortalPreviewEnabled({[flag]:'1'})).toBe(false);
  });
  it('uses only actor from authenticated session and selected level',async()=>{
    const res=response();
    await handler({method:'POST',body:{action:'teacher-school-portal-preview',educationLevel:H,userId:'fake',organizationId:'fake'}},res);
    expect(actor).toHaveBeenCalledWith(session.id);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_portal_students_preview',{p_org:session.organizationId,p_actor:session.id,p_level:H});
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
    expect(res.json).toHaveBeenCalledWith({success:true,data});
  });
  it('rejects invalid level and never reads the DB outside preview',async()=>{
    const res=response();await handler({method:'POST',body:{action:'teacher-school-portal-preview',educationLevel:'BOGUS'}},res);
    expect(res.status).toHaveBeenCalledWith(400);expect(rpc).not.toHaveBeenCalled();
    preview.mockReturnValue(false);
    const disabled=response();await handler({method:'POST',body:{action:'teacher-school-portal-preview',educationLevel:H}},disabled);
    expect(disabled.status).toHaveBeenCalledWith(404);expect(rpc).not.toHaveBeenCalled();
  });
  it('rejects incomplete password session, non-teacher and revoked school',async()=>{
    guard.mockResolvedValueOnce(undefined);
    await handler({method:'POST',body:{action:'teacher-school-portal-preview'}},response());
    expect(rpc).not.toHaveBeenCalled();
    actor.mockResolvedValueOnce({...session,role:'STUDENT'});
    await expect(readTeacherPortalPreview(session.id,H)).rejects.toThrow('Teacher required');
    rpc.mockResolvedValueOnce({data:null,error:{code:'42501',message:'private'}});
    const revoked=response();await handler({method:'POST',body:{action:'teacher-school-portal-preview',educationLevel:H}},revoked);
    expect(revoked.status).toHaveBeenCalledWith(403);expect(JSON.stringify(revoked.json.mock.calls)).not.toContain('private');
  });
  it('blocks legacy data actions for opted-in teachers, including forged level fields',async()=>{
    const res=response();await handler({method:'POST',body:{action:'list',entity:'Ogrenciler',educationLevel:H}},res);
    expect(res.status).toHaveBeenCalledWith(403);expect(rpc).not.toHaveBeenCalled();
  });
  it('174 scopes detail to the session and drops raw contacts',async()=>{
    const students=[{id:'pupil',name:'Test',gradeLevel:9,className:'9-A',individuallyAssigned:false}];
    const profile={...data,students,studentCount:1,detail:{id:'pupil',studentNumber:'0003',permittedPhone:'111',email:'secret',phone:'secret',parentPhone:'secret'}};
    rpc.mockResolvedValue({data:profile,error:null});
    const res=response();
    await handler({method:'POST',body:{action:'teacher-school-portal-preview',educationLevel:H,detailStudentId:'pupil',actorId:'fake',organizationId:'fake'}},res);
    expect(rpc).toHaveBeenCalledWith('education_teacher_student_detail',{p_org:session.organizationId,p_actor:session.id,p_student:'pupil',p_level:H});
    expect(res.json.mock.calls[0][0].data.detail).toMatchObject({studentNumber:'0003',permittedPhone:'111'});
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('secret');
    expect((await readTeacherPortalPreview(session.id,H)).detail).toBeUndefined();
    expect((await readTeacherPortalPreview(session.id,H,'other')).detail).toBeUndefined();
    rpc.mockResolvedValue({data:{...profile,detail:{id:'other'}},error:null});
    await expect(readTeacherPortalPreview(session.id,H,'pupil')).rejects.toThrow('Invalid student detail');
  });
  it('174 keeps basic detail available before migration',async()=>{
    rpc.mockResolvedValueOnce({error:{code:'PGRST202'}});
    expect(await readTeacherPortalPreview(session.id,H,'pupil')).toEqual(data);
    expect(rpc).toHaveBeenLastCalledWith('education_teacher_portal_students_preview',expect.anything());
  });
});
