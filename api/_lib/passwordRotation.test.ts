import {afterEach, expect, it, vi} from 'vitest';
import handler from '../auth.js';
import {issueSession} from './session.js';
import {hashPbkdf2Password} from './authCrypto.js';
import {requireCompletedPasswordChange} from './firstLoginGuard.js';

const {rpc, user, credential} = vi.hoisted(() => ({rpc:vi.fn(), user:vi.fn(), credential:vi.fn()}));
vi.mock('./teacherPortalPreview.js', () => ({isTeacherPortalPreviewEnabled:()=>true}));
vi.mock('./supabase.js', async importOriginal => ({
  ...await importOriginal<typeof import('./supabase.js')>(), getSupabaseServerClient:()=>({rpc}),
}));
vi.mock('./supabaseAuthRepository.js', async importOriginal => ({
  ...await importOriginal<typeof import('./supabaseAuthRepository.js')>(),
  findAuthUserById:user, findAuthCredentialByUserId:credential, findMustChangePasswordByUserId:()=>false,
}));

function response() {
  return {code:0, cookie:'',
    status(code:number){this.code=code;return this;},
    json(){return this;},
    setHeader(_name:string,value:string){this.cookie=value;},
  };
}
afterEach(()=>vi.unstubAllEnvs());

for(const role of ['ADMIN','TEACHER','STUDENT']) {
  it.each([true,false])(role+' rotates the signed cookie, remembered=%s',async remembered=>{
    vi.stubEnv('AUTH_SESSION_SECRET','isolated-test');
    const id='synthetic-'+role;
    user.mockResolvedValue({id,role,isActive:true,organizationId:'org',email:'test@example.invalid',displayName:role});
    const currentPassword='Synthetic-A1';
    credential.mockResolvedValue({userId:id,passwordHash:hashPbkdf2Password(currentPassword),mustChangePassword:remembered});
    let active='12345678-1234-4234-8234-123456789012';
    rpc.mockImplementation((name,p)=>{
      if(p.p_user!==id || p.p_sid!==active)return {data:false};
      if(name==='education_portal_session_verify')return {data:true};
      if(name!=='education_portal_session_rotate_password')throw Error('unexpected RPC');
      active=p.p_next;
      return {data:remembered?'remembered':'session'};
    });
    const initial=response();
    await issueSession(initial,{id},remembered,active);
    const headers={cookie:initial.cookie.split(';')[0]};
    const change={action:'change-password',currentPassword,newPassword:'Synthetic-B2',rememberMe:!remembered};
    const changed=response();
    await handler({method:'POST',headers,body:change},changed);
    expect(changed.code).toBe(200);
    expect(changed.cookie).toContain('HttpOnly');
    expect(changed.cookie.includes('Max-Age=2592000')).toBe(remembered);
    if(!remembered)expect(changed.cookie).not.toContain('Max-Age');
    expect(changed.cookie).not.toBe(initial.cookie);
    const retry=response();
    await handler({method:'POST',headers,body:change},retry);
    expect(retry.code).toBe(401);
    expect(retry.cookie).toBe('');
    for(const valid of [false,true]){
      const request={headers:valid?{cookie:changed.cookie.split(';')[0]}:headers};
      const restored=response();
      await handler({...request,method:'POST',body:{action:'restore-session'}},restored);
      expect(restored.code).toBe(valid?200:401);
      const guard=response();
      expect(await requireCompletedPasswordChange(request,guard)).toBe(valid?id:undefined);
      if(!valid)expect(guard.code).toBe(401);
    }
  });
}
