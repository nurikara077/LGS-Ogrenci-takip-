import {beforeEach,describe,expect,it,vi} from 'vitest';
const {rpc,preview}=vi.hoisted(()=>({rpc:vi.fn(),preview:vi.fn()}));
vi.mock('./supabase.js',()=>({getSupabaseServerClient:()=>({rpc})}));
vi.mock('./teacherPortalPreview.js',()=>({isTeacherPortalPreviewEnabled:preview}));
import {issueSession} from './session.js';
import {verifiedPortalSessionUserId,issuePortalSession,revokePortalSession,changePortalSessionPassword} from './portalSession.js';
const sid='12345678-1234-4234-8234-123456789012';
function req(id?:string){let cookie='';issueSession({setHeader:(_key,value)=>{cookie=value;}},{id:'pupil'},false,id);return {headers:{cookie}};}
beforeEach(()=>{vi.resetAllMocks();vi.stubEnv('AUTH_SESSION_SECRET','test-secret');preview.mockReturnValue(true);rpc.mockResolvedValue({data:true,error:null});return()=>vi.unstubAllEnvs();});
describe('staging revocable sessions',()=>{
 it('rejects legacy stateless cookie in preview but leaves production behavior unchanged',async()=>{expect(await verifiedPortalSessionUserId(req())).toBeUndefined();expect(rpc).not.toHaveBeenCalled();preview.mockReturnValue(false);expect(await verifiedPortalSessionUserId(req())).toBe('pupil');});
 it('rechecks signed session ID and rejects revoked session',async()=>{expect(await verifiedPortalSessionUserId(req(sid))).toBe('pupil');expect(rpc).toHaveBeenCalledWith('education_portal_session_verify',{p_user:'pupil',p_sid:sid});rpc.mockResolvedValueOnce({data:false,error:null});expect(await verifiedPortalSessionUserId(req(sid))).toBeUndefined();});
 it('issues credential-matched session and rechecks hash during password change',async()=>{const id=await issuePortalSession('pupil','hash',false);expect(id).toBeTruthy();expect(rpc).toHaveBeenCalledWith('education_portal_session_issue',expect.objectContaining({p_user:'pupil',p_hash:'hash',p_sid:id}));rpc.mockResolvedValueOnce({data:'session'});const rotated=await changePortalSessionPassword(req(sid),'old','new');expect(rotated?.rememberMe).toBe(false);expect(rotated?.sid).not.toBe(sid);expect(rpc).toHaveBeenCalledWith('education_portal_session_rotate_password',{p_user:'pupil',p_sid:sid,p_old:'old',p_new:'new',p_next:rotated?.sid});});
 it('revokes on logout and fails closed on RPC error',async()=>{await revokePortalSession(req(sid));expect(rpc).toHaveBeenCalledWith('education_portal_session_revoke',{p_user:'pupil',p_sid:sid});rpc.mockResolvedValueOnce({data:null,error:{message:'private'}});await expect(verifiedPortalSessionUserId(req(sid))).rejects.toThrow('Session validation failed');});
});
