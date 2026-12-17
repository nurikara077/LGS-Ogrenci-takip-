import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';
import {parseAdminSchoolAccess,parseDirectoryInput,parseAdminDirectory,parseAdminMutation,parseAdminMutationResult} from '../../src/utils/adminSchoolManagement.js';
const actions=['admin-school-management-access','admin-school-directory','admin-school-mutate'] as const;
type Action=typeof actions[number];
export function isAdminSchoolAction(v:unknown):v is Action{return actions.some(x=>x===v);}
export class AdminSchoolError extends Error{constructor(readonly status:400|403|409|502){super('Admin school operation failed.');}}
export async function runAdminSchoolPreview(sessionId:string,level:SchoolLevel|null,action:Action,input:unknown){
 const actor=await requireSupabaseActor(sessionId);
 if(actor.role!=='ADMIN')throw new SupabaseActorAuthenticationError('Admin required.');
 const common={o:actor.organizationId,a:actor.id};let rpc:string,args:Record<string,unknown>;
 try{
  if(action==='admin-school-management-access'){if(level!==null||input!==undefined)throw Error();rpc='education_admin_school_access';args=common;}
  else{
   if(!level)throw Error();
   if(action==='admin-school-directory'){rpc='education_admin_school_directory';args={...common,l:level,p_kind:parseDirectoryInput(input).kind};}
   else{rpc='education_admin_school_mutate';args={...common,l:level,p:parseAdminMutation(input)};}
  }
 }catch{throw new AdminSchoolError(400);}
 const {data,error}=await getSupabaseServerClient().rpc(rpc,args);
 if(error)throw new AdminSchoolError(error.code==='42501'?403:['PT409','23505'].includes(error.code)?409:['22023','22P02'].includes(error.code)?400:502);
 try{
  if(action==='admin-school-management-access')return parseAdminSchoolAccess(data);
  if(!level)throw Error();
  return action==='admin-school-directory'?parseAdminDirectory(data,level,parseDirectoryInput(input).kind):parseAdminMutationResult(data,level,parseAdminMutation(input));
 }catch{throw new AdminSchoolError(502);}
}
