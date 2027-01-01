import type {SchoolLevel} from './schoolLevelScope.js';
import type {Notification} from '../types.js';
export type NotificationScope={educationLevel:SchoolLevel;notificationCount:number;unreadCount:number;notifications:Notification[]};
export type AnnouncementAudience='TEACHER'|'STUDENT';
export type AudiencePreview={educationLevel:SchoolLevel;audience:AnnouncementAudience;recipientCount:number;rosterToken:string};
export type AnnouncementRequest={requestId:string;audience:AnnouncementAudience;recipientCount:number;rosterToken:string;title:string;message:string};
const types=new Set(['NEW_TASK','TASK_COMPLETED','TASK_OVERDUE','STUDY_RECORD_ENTERED','ANNOUNCEMENT']);
function fail():never{throw Error('Invalid school notification data');}
function rec(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function str(v:unknown,max=1000){if(typeof v!=='string'||!v.trim()||v.length>max)return fail();return v;}
function int(v:unknown){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail();return v;}
function keys(v:Record<string,unknown>,k:string[]){if(Object.keys(v).length!==k.length||Object.keys(v).some(x=>!k.includes(x)))fail();}
function role(v:unknown):AnnouncementAudience{if(v==='TEACHER'||v==='STUDENT')return v;return fail();}
function token(v:unknown){const s=str(v,64);if(!/^[a-f0-9]{64}$/.test(s))return fail();return s;}
export function parseNotificationScope(v:unknown,l:SchoolLevel,userId:string):NotificationScope{
 const r=rec(v);if(r.educationLevel!==l||!Array.isArray(r.notifications)||r.notifications.length>200)return fail();
 const notificationCount=int(r.notificationCount),unreadCount=int(r.unreadCount);
 const notifications=r.notifications.map(x=>{
  const n=rec(x),id=str(n.id),type=str(n.type),createdAt=str(n.createdAt,100);
  if(n.userId!==userId||!types.has(type)||typeof n.isRead!=='boolean'||typeof n.message!=='string'||!Number.isFinite(Date.parse(createdAt)))return fail();
  return {id,userId,type:type as Notification['type'],title:str(n.title,1000),message:n.message,isRead:n.isRead,createdAt};
 });
 const visibleUnread=notifications.filter(n=>!n.isRead).length;
 if(new Set(notifications.map(n=>n.id)).size!==notifications.length||notifications.length!==Math.min(notificationCount,200)
  ||unreadCount>notificationCount||visibleUnread>unreadCount||unreadCount-visibleUnread>notificationCount-notifications.length)return fail();
 return {educationLevel:l,notificationCount,unreadCount,notifications};
}
export function parseMarkInput(v:unknown){const r=rec(v);keys(r,['notificationId']);return {notificationId:r.notificationId===null?null:str(r.notificationId)};}
export function parseMarkResult(v:unknown,l:SchoolLevel,id:string|null){const r=rec(v),updatedCount=int(r.updatedCount);if(r.educationLevel!==l||(id!==null&&updatedCount>1))return fail();return {educationLevel:l,updatedCount};}
export function parseAudienceInput(v:unknown){const r=rec(v);keys(r,['audience']);return {audience:role(r.audience)};}
export function parseAudiencePreview(v:unknown,l:SchoolLevel,a:AnnouncementAudience):AudiencePreview{
 const r=rec(v);if(r.educationLevel!==l||r.audience!==a)return fail();
 return {educationLevel:l,audience:a,recipientCount:int(r.recipientCount),rosterToken:token(r.rosterToken)};
}
export function parseAnnouncementRequest(v:unknown):AnnouncementRequest{
 const r=rec(v);keys(r,['requestId','audience','recipientCount','rosterToken','title','message']);
 const requestId=str(r.requestId,36).toLowerCase(),recipientCount=int(r.recipientCount);
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(requestId)||recipientCount<1||recipientCount>1000)return fail();
 return {requestId,audience:role(r.audience),recipientCount,rosterToken:token(r.rosterToken),title:str(r.title,120).trim(),message:str(r.message,1000).trim()};
}
export function parseAnnouncementResult(v:unknown,l:SchoolLevel,p:AnnouncementRequest){
 const r=rec(v);if(r.educationLevel!==l||r.requestId!==p.requestId||r.sentCount!==p.recipientCount||typeof r.replayed!=='boolean')return fail();
 return {educationLevel:l,requestId:p.requestId,sentCount:p.recipientCount,replayed:r.replayed};
}
export async function schoolNotificationRequest(action:string,level:SchoolLevel,input:unknown,signal:AbortSignal):Promise<unknown>{
 const response=await fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action,educationLevel:level,...(input===undefined?{}:{data:input})})});
 if(!response.ok)throw Error(response.status===409?'Alıcı listesi veya istek değişti. Yeniden kontrol edin.':'Bildirim işlemi doğrulanamadı.');
 const data=rec(await response.json());if(data.success!==true)return fail();return data.data;
}

export function parseNotificationTarget(value:unknown,level:SchoolLevel,id:string){
 const data=rec(value);
 if(data.educationLevel!==level||data.notificationId!==id)return fail();
 if(data.target===null)return null;
 const target=rec(data.target);
 if(!Array.isArray(target.lines)||target.lines.length>16)return fail();
 return {heading:str(target.heading,2000),lines:target.lines.map(line=>str(line,2000))};
}
