import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it,vi,afterEach} from 'vitest';
import {parseTeacherPortalSnapshot} from '../utils/teacherSchoolPortal';
import type {SchoolLevel} from '../utils/schoolLevelScope';
const state=vi.hoisted(()=>({role:'TEACHER'}));
vi.mock('../context/AppContext',()=>({useApp:()=>({
  currentUser:{id:'teacher',role:state.role,fullName:'Test Öğretmen'},
  notifications:[],logout:()=>undefined,isLoggingOut:false,
})}));
import {Navbar} from '../components/Navbar';
import {fetchTeacherPortalPreview,TeacherSchoolPortalPreview} from '../components/teacher/TeacherSchoolPortalPreview';

const M='MIDDLE_SCHOOL' as const;
const H='HIGH_SCHOOL' as const;
const access=(allowed:SchoolLevel[])=>({assignedLevels:allowed,grantedLevels:allowed,allowedLevels:allowed,
  defaultLevel:allowed[0]??null,status:allowed.length?'READY':'NO_ASSIGNMENTS'});
const make=(allowed:SchoolLevel[],level:SchoolLevel|null)=>({
  access:access(allowed),educationLevel:level,studentCount:level?1:0,
  students:level?[{id:'s',name:'Test Öğrenci',className:level===M?'8-A':'9-A',gradeLevel:level===M?8:9,individuallyAssigned:false}]:[],
});
afterEach(()=>{vi.unstubAllGlobals();state.role='TEACHER';});
describe('teacher portal scope validation',()=>{
  it.each([{allowed:[M],level:M},{allowed:[H],level:H},{allowed:[M,H],level:M},{allowed:[],level:null}])(
    'uses only the verified default $level',({allowed,level})=>{
      expect(parseTeacherPortalSnapshot(make(allowed,level),null).educationLevel).toBe(level);
    });
  it('allows a requested second level only if granted',()=>{
    expect(parseTeacherPortalSnapshot(make([M,H],H),H).educationLevel).toBe(H);
    expect(()=>parseTeacherPortalSnapshot(make([M],H),H)).toThrow();
  });
  it('rejects wrong level, invalid grades, duplicates and inconsistent status',()=>{
    const original=make([M,H],M);
    for(const bad of [
      {...original,educationLevel:H},
      {...original,access:{...original.access,defaultLevel:H}},
      {...original,access:{...original.access,allowedLevels:[H,M]}},
      {...original,students:[{...original.students[0],gradeLevel:11}]},
      {...original,studentCount:2,students:[original.students[0],original.students[0]]},
      {...original,students:[{...original.students[0],className:null,gradeLevel:null}]},
    ]) expect(()=>parseTeacherPortalSnapshot(bad,null)).toThrow();
  });
  it('accepts an individually assigned classless pupil and strips extra fields',()=>{
    const original=make([H],H);
    const parsed=parseTeacherPortalSnapshot({...original,students:[{...original.students[0],gradeLevel:null,className:null,individuallyAssigned:true,email:'private@example.invalid'}]},null);
    expect(parsed.students[0]).not.toHaveProperty('email');
    expect(parsed.students[0].individuallyAssigned).toBe(true);
  });
  it('uses no browser cache or user id in the request',async()=>{
    const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({success:true,data:make([M,H],H)})});
    vi.stubGlobal('fetch',fetch);
    expect((await fetchTeacherPortalPreview(H,new AbortController().signal)).educationLevel).toBe(H);
    expect(fetch).toHaveBeenCalledWith('/api/data',expect.objectContaining({cache:'no-store',credentials:'same-origin',body:JSON.stringify({action:'teacher-school-portal-preview',educationLevel:H})}));
  });
  it('rejects revoked access and malformed response without fallback',async()=>{
    const fetch=vi.fn().mockResolvedValue({ok:false,status:403});
    vi.stubGlobal('fetch',fetch);
    await expect(fetchTeacherPortalPreview(H,new AbortController().signal)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
    fetch.mockResolvedValue({ok:true,json:async()=>({success:true,data:make([M],M)})});
    await expect(fetchTeacherPortalPreview(H,new AbortController().signal)).rejects.toThrow();
  });
});
function nav(allowed:SchoolLevel[],level:SchoolLevel|null,busy=false){
  return renderToStaticMarkup(<Navbar activeTab="teacher-dashboard" onBack={()=>undefined} onOpenNotifications={()=>undefined}
    schoolPortal={{levels:allowed,level,busy,onChange:()=>undefined}}/>);
}
describe('teacher portal navigation',()=>{
  it('shows an accessible school-name dropdown only for two verified levels',()=>{
    const html=nav([M,H],H);
    expect(html).toContain('<select class="tarhan-school-select" aria-label="Okul kademesi"');
    expect(html).toContain('<option value="HIGH_SCHOOL" selected="">Özel Başakşehir Tarhan Anadolu Lisesi</option>');
    expect(html).toContain('<option value="MIDDLE_SCHOOL">Özel Başakşehir Tarhan Ortaokulu</option>');
    expect(html).toContain('Lise Öğretmen Portalı');
    expect(nav([M,H],M)).toContain('<option value="MIDDLE_SCHOOL" selected="">');
    expect(html).not.toContain('aria-label="Bildirimler"');
    expect(nav([H],H)).not.toContain('aria-label="Okul kademesi"');
    expect(nav([H],H)).toContain('Özel Başakşehir Tarhan Anadolu Lisesi');
    expect(nav([H],H)).not.toContain('Özel Başakşehir Tarhan Ortaokulu');
    expect(nav([M],M)).toContain('Özel Başakşehir Tarhan Ortaokulu');
    expect(nav([M],M)).not.toContain('Özel Başakşehir Tarhan Anadolu Lisesi');
    expect(nav([],null)).not.toContain('aria-label="Okul kademesi"');
    expect(nav([],null)).not.toContain('Özel Başakşehir Tarhan Anadolu Lisesi');
  });
  it('shows the verified school notification bell and scoped unread count only',()=>{
    const scoped=(level:SchoolLevel|null)=>renderToStaticMarkup(<Navbar activeTab="teacher-dashboard" onBack={()=>undefined} onOpenNotifications={()=>undefined}
      schoolPortal={{levels:[M,H],level,busy:false,unreadCount:7,onChange:()=>undefined}}/>);
    expect(scoped(H)).toContain('aria-label="Bildirimler"');
    expect(scoped(H)).toContain('>7</span>');
    expect(scoped(null)).not.toContain('aria-label="Bildirimler"');
  });
  it('disables school changes while a request is pending or the active level is unknown',()=>{
    const busy=nav([M,H],H,true);
    expect(busy.match(/<select[^>]*>/)?.[0]).toContain('disabled=""');
    expect(nav([M,H],H).match(/<select[^>]*>/)?.[0]).not.toContain('disabled');
    const unknown=nav([M,H],null);
    expect(unknown.match(/<select[^>]*>/)?.[0]).toContain('disabled=""');
    expect(unknown).toContain('Okul doğrulanıyor');
    expect(nav([M],H)).not.toContain('Lise Öğretmen Portalı');
  });
  it('never shows the teacher switch to admin or student',()=>{
    for(const role of ['INSTITUTE_ADMIN','STUDENT']){
      state.role=role;
      expect(nav([M,H],H)).not.toContain('aria-label="Okul kademesi"');
    }
  });
  it('renders a loading state before any authenticated data is verified',()=>{
    const html=renderToStaticMarkup(<TeacherSchoolPortalPreview/>);
    expect(html).toContain('Öğretmen paneli yükleniyor');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('class="teacher-skeleton" aria-hidden="true"');
    expect(html).not.toContain('Kademe ve öğrenciler doğrulanıyor');
    expect(html).not.toContain('Öğrencilerim');
  });
});

