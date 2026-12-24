import {randomUUID} from 'node:crypto';
import {getSupabaseServerClient} from './supabase.js';
import {isTeacherPortalPreviewEnabled} from './teacherPortalPreview.js';
import {signedSessionPayload,sessionUserId} from './session.js';
type Request={headers?:Record<string,string|string[]|undefined>};
async function call(name:string,params:Record<string,unknown>){const {data,error}=await getSupabaseServerClient().rpc(name,params);if(error)throw Error('Session validation failed.');return data===true;}
export async function verifiedPortalSessionUserId(req:Request){
 if(!isTeacherPortalPreviewEnabled())return sessionUserId(req);
 const token=signedSessionPayload(req);if(!token?.sid)return undefined;
 return await call('education_portal_session_verify',{p_user:token.id,p_sid:token.sid})?token.id:undefined;
}
export async function issuePortalSession(userId:string,passwordHash:string,rememberMe:boolean){
 if(!isTeacherPortalPreviewEnabled())return undefined;
 const sid=randomUUID(),expiresAt=new Date(Date.now()+(rememberMe?30*24:8)*3600000).toISOString();
 if(!await call('education_portal_session_issue',{p_user:userId,p_hash:passwordHash,p_sid:sid,p_expires:expiresAt}))throw Error('Session changed.');
 return sid;
}
export async function revokePortalSession(req:Request){if(!isTeacherPortalPreviewEnabled())return;const token=signedSessionPayload(req);if(token?.sid)await call('education_portal_session_revoke',{p_user:token.id,p_sid:token.sid});}
export async function changePortalSessionPassword(req:Request,oldHash:string,newHash:string){
 const token=signedSessionPayload(req);
 if(!token?.sid)return null;
 const sid=randomUUID();
 const {data,error}=await getSupabaseServerClient().rpc('education_portal_session_rotate_password',{
   p_user:token.id,p_sid:token.sid,p_old:oldHash,p_new:newHash,p_next:sid,
 });
 if(error)throw Error('Session rotation failed.');
 if(data!=='session' && data!=='remembered')return null;
 return {sid,rememberMe:data==='remembered'};
}
