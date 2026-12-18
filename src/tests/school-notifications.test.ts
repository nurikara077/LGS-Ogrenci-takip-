import {describe,expect,it,vi,afterEach} from 'vitest';
import {parseNotificationScope,parseMarkInput,parseMarkResult,parseAudiencePreview,parseAnnouncementRequest,parseAnnouncementResult,schoolNotificationRequest} from '../utils/schoolNotifications';
const H='HIGH_SCHOOL',M='MIDDLE_SCHOOL';
const notification={id:'n1',userId:'u1',type:'ANNOUNCEMENT',title:'Title',message:'Text',isRead:false,createdAt:'2026-12-16T18:00:00Z'};
const data={educationLevel:H,notificationCount:1,unreadCount:1,notifications:[notification]};
const requestId='12345678-1234-4234-8234-123456789012',rosterToken='a'.repeat(64);
const announcement={requestId,audience:'TEACHER',recipientCount:2,rosterToken,title:'Notice',message:'Message'};
afterEach(()=>vi.unstubAllGlobals());
describe('school notification validation',()=>{
 it('rejects a different school or recipient and strips extra metadata',()=>{
  expect(parseNotificationScope({...data,notifications:[{...notification,organizationId:'private'}]},H,'u1')).toEqual(data);
  expect(()=>parseNotificationScope(data,M,'u1')).toThrow();
  expect(()=>parseNotificationScope(data,H,'u2')).toThrow();
 });
 it('rejects duplicate ids, inconsistent counts, invalid type or date',()=>{
  for(const bad of [{...data,notifications:[notification,notification],notificationCount:2,unreadCount:2},{...data,unreadCount:0},{...data,notificationCount:2},{...data,notifications:[{...notification,type:'FORGED'}]},{...data,notifications:[{...notification,createdAt:'bad date'}]}])
   expect(()=>parseNotificationScope(bad,H,'u1')).toThrow();
 });
 it('permits only scoped mark operations and checks one vs all response',()=>{
  expect(parseMarkInput({notificationId:null})).toEqual({notificationId:null});
  expect(()=>parseMarkInput({notificationId:'n',userId:'other'})).toThrow();
  expect(()=>parseMarkResult({educationLevel:M,updatedCount:1},H,'n')).toThrow();
  expect(()=>parseMarkResult({educationLevel:H,updatedCount:2},H,'n')).toThrow();
  expect(parseMarkResult({educationLevel:H,updatedCount:2},H,null).updatedCount).toBe(2);
 });
 it('validates a reviewed audience and exact idempotent announcement response',()=>{
  const preview={educationLevel:H,audience:'TEACHER',recipientCount:2,rosterToken};
  expect(parseAudiencePreview(preview,H,'TEACHER')).toEqual(preview);
  expect(()=>parseAudiencePreview(preview,H,'STUDENT')).toThrow();
  expect(()=>parseAudiencePreview({...preview,rosterToken:'fake'},H,'TEACHER')).toThrow();
  const p=parseAnnouncementRequest(announcement);expect(p).toEqual(announcement);
  expect(()=>parseAnnouncementRequest({...announcement,recipientCount:0})).toThrow();
  expect(()=>parseAnnouncementRequest({...announcement,userIds:['other']})).toThrow();
  expect(()=>parseAnnouncementRequest({...announcement,message:' '})).toThrow();
  const result={educationLevel:H,requestId,sentCount:2,replayed:true};
  expect(parseAnnouncementResult(result,H,p)).toEqual(result);
  expect(()=>parseAnnouncementResult({...result,sentCount:1},H,p)).toThrow();
 });
 it('uses no-store, the selected level, and no client actor identity',async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({success:true,data})});vi.stubGlobal('fetch',fetch);
  await expect(schoolNotificationRequest('school-notifications-list',H,undefined,new AbortController().signal)).resolves.toEqual(data);
  expect(fetch).toHaveBeenCalledWith('/api/data',expect.objectContaining({cache:'no-store',credentials:'same-origin',body:JSON.stringify({action:'school-notifications-list',educationLevel:H})}));
 });
});
