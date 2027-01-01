import {notificationTarget} from './schoolNotificationTarget.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';
import {parseNotificationScope,parseMarkInput,parseMarkResult,parseAudienceInput,parseAudiencePreview,parseAnnouncementRequest,parseAnnouncementResult} from '../../src/utils/schoolNotifications.js';
const actions=['school-notifications-list','school-notifications-target','school-notifications-mark','admin-school-announcement-preview','admin-school-announcement-send'] as const;
export type SchoolNotificationAction=typeof actions[number];
export function isSchoolNotificationAction(v:unknown):v is SchoolNotificationAction{return actions.some(a=>a===v);}
export class SchoolNotificationError extends Error{constructor(readonly status:400|403|409|502){super('School notification operation failed.');}}
export async function runSchoolNotificationPreview(sessionUserId:string,l:SchoolLevel,action:SchoolNotificationAction,input:unknown){
 const actor=await requireSupabaseActor(sessionUserId);
 if(action.startsWith('admin-')&&actor.role!=='ADMIN')throw new SupabaseActorAuthenticationError('Admin required.');
 if(action==='school-notifications-target'){
  let notificationId;
  try{notificationId=parseMarkInput(input).notificationId;}catch{throw new SchoolNotificationError(400);}
  if(!notificationId)throw new SchoolNotificationError(400);
  return {educationLevel:l,notificationId,target:await notificationTarget(actor,l,notificationId)};
 }
 const common={o:actor.organizationId,a:actor.id,l};let rpc:string,args:Record<string,unknown>;
 try{
  switch(action){
   case 'school-notifications-list':if(input!==undefined)throw Error();rpc='education_school_notifications_list';args=common;break;
   case 'school-notifications-mark':rpc='education_school_notifications_mark';args={...common,p_id:parseMarkInput(input).notificationId};break;
   case 'admin-school-announcement-preview':rpc='education_school_announcement_preview';args={...common,p_role:parseAudienceInput(input).audience};break;
   case 'admin-school-announcement-send':rpc='education_school_announcement_send';args={...common,p:parseAnnouncementRequest(input)};break;
  }
 }catch{throw new SchoolNotificationError(400);}
 const {data,error}=await getSupabaseServerClient().rpc(rpc,args);
 if(error)throw new SchoolNotificationError(error.code==='42501'?403:error.code==='PT409'?409:['22023','22P02'].includes(error.code)?400:502);
 try{
  switch(action){
   case 'school-notifications-list':return parseNotificationScope(data,l,actor.id);
   case 'school-notifications-mark':return parseMarkResult(data,l,parseMarkInput(input).notificationId);
   case 'admin-school-announcement-preview':return parseAudiencePreview(data,l,parseAudienceInput(input).audience);
   case 'admin-school-announcement-send':return parseAnnouncementResult(data,l,parseAnnouncementRequest(input));
  }
 }catch{throw new SchoolNotificationError(502);}
}
