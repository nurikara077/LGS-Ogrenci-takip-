import {createHmac} from 'node:crypto';
import {hashPbkdf2Password,issueInitialCredential} from './authCrypto.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';
import {isPasswordReset,parseLifecycleDirectoryInput,parseLifecycleDirectory,parseLifecycleMutation,parseLifecycleResult} from '../../src/utils/adminLifecycle.js';
import {AdminSchoolError} from './adminSchoolPreview.js';
export async function runAdminLifecyclePreview(sessionId:string,l:SchoolLevel,action:'admin-lifecycle-directory'|'admin-lifecycle-mutate',input:unknown){
 const actor=await requireSupabaseActor(sessionId);if(actor.role!=='ADMIN')throw new SupabaseActorAuthenticationError('Admin required.');
 const common={o:actor.organizationId,a:actor.id,l};
 if(action==='admin-lifecycle-directory'){
  let kind;try{kind=parseLifecycleDirectoryInput(input).kind;}catch{throw new AdminSchoolError(400);}
  const {data,error}=await getSupabaseServerClient().rpc('education_admin_lifecycle_directory',{...common,p_kind:kind});
  if(error)throw new AdminSchoolError(error.code==='42501'?403:502);
  try{return parseLifecycleDirectory(data,l,kind);}catch{throw new AdminSchoolError(502);}
 }
 let p;try{p=parseLifecycleMutation(input,l);}catch{throw new AdminSchoolError(400);}
 let body:Record<string,unknown>=p;
 let issued:string|undefined;
 if(isPasswordReset(p.operation)){
  const secret=process.env.AUTH_SESSION_SECRET;
  if(!secret)throw new AdminSchoolError(502);
  // The database compares receipts without the salted password hash. Bind retries
  // to the same authorized reset, never to newly generated random credentials.
  const credentialFingerprint=createHmac('sha256',secret).update(JSON.stringify([
   'admin-reset-v1',actor.organizationId,actor.id,l,p.operation,p.entityId,p.expectedVersion,p.requestId,
  ])).digest('hex');
  const credential=issueInitialCredential();
  issued=credential.initialPassword;
  body={...p,passwordHash:credential.passwordHash,credentialFingerprint};
 }else if('temporaryPassword' in p){const {temporaryPassword,...safe}=p;const secret=process.env.AUTH_SESSION_SECRET;if(!secret)throw new AdminSchoolError(502);
  body={...safe,passwordHash:hashPbkdf2Password(temporaryPassword),credentialFingerprint:createHmac('sha256',secret).update(JSON.stringify([actor.organizationId,actor.id,p.requestId,temporaryPassword])).digest('hex')};
 }
 const {data,error}=await getSupabaseServerClient().rpc('education_admin_lifecycle_mutate',{...common,p:body});
 if(error)throw new AdminSchoolError(error.code==='42501'?403:['PT409','23505'].includes(error.code)?409:['22023','22P02'].includes(error.code)?400:502);
 try{
  const result=parseLifecycleResult(data,l,p);
  if(issued && !result.replayed)return {...result,temporaryPassword:issued};
  return result;
 }catch{throw new AdminSchoolError(502);}
}
