import {describe, expect, it} from 'vitest';
import {reconcileExamResults as reconcile} from '../utils/examReconciliation';
import {parseExamSnapshot, YKS_SECTIONS, type YksType} from '../utils/teacherSchoolExams';

const scope = {organizationId:'org',studentId:'s1'};
const header = {id:'r1', title:'Deneme', examDate:'2026-11-30'};
const subjects = ['Türkçe','İnkılap Tarihi','Din Kültürü','İngilizce','Matematik','Fen Bilimleri']
  .map((subjectName,i) => ({subjectId:String(i),subjectName,correct:i+1,incorrect:1}));
const old = {...header,importId:'source',createdAt:'2026-11-30T12:00:00Z',subjects};
const legacy = {...scope,results:[old]};
const scores = subjects.map(s=>({section:s.subjectName,correct:s.correct,incorrect:s.incorrect,questionCount:null}));
const row = {...header,examType:'LGS',scores};
function snapshot(results: unknown[] = [row], high = false) {
  const educationLevel = high ? 'HIGH_SCHOOL' : 'MIDDLE_SCHOOL';
  return {...scope,...parseExamSnapshot({...scope,educationLevel,results,resultCount:results.length},educationLevel,scope.studentId)};
}

describe('196 · 30 Kasım LGS ve Tarhan360',()=>{
  it('matches six subjects in two sessions independently of order and labels',()=>{
    const next = snapshot([{...row,scores:scores.map((s,i)=>i===1?{...s,section:'Sosyal Bilgiler'}:s).reverse()}]);
    const saved = JSON.stringify([legacy,next]);
    const [r] = reconcile(legacy,next).lgs;
    expect(r.status).toBe('match');
    expect(r.importIds).toEqual(['source']);
    expect(r.subjects.map(s=>s.session)).toEqual(['verbal','verbal','verbal','verbal','numeric','numeric']);
    expect(r.subjects.map(s=>s.previous?.subjectId)).toEqual(['0','1','2','3','4','5']);
    expect(JSON.stringify([legacy,next])).toBe(saved);
  });
  it.each([{studentId:'s2'},{organizationId:'other'},{studentId:''}])('rejects mismatched scopes %j',change=>{
    expect(()=>reconcile(legacy,{...snapshot(),...change})).toThrow();
  });
  it('does not join by date or title',()=>{
    expect(reconcile(legacy,snapshot([{...row,id:'r2'}])).lgs.map(r=>r.status)).toEqual(['legacy-only','current-only']);
    expect(reconcile(legacy,snapshot([{...row,examDate:'2026-12-01'}])).lgs[0].status).toBe('metadata-changed');
  });
  it('keeps missing and zero distinct',()=>{
    const result = reconcile(legacy,snapshot([{...row,scores:[{...scores[0],correct:0}]}])).lgs[0];
    expect(result.status).toBe('changed');
    expect(result.subjects.map(s=>s.status)).toEqual(['changed',...Array(5).fill('legacy-only')]);
    expect(reconcile({...legacy,results:[{...old,subjects:subjects.slice(0,1)}]},
      snapshot([{...row,scores:scores.slice(0,1)}])).lgs[0].status).toBe('partial');
  });
  it('checks incorrect and question counts separately',()=>{
    for(const change of [{incorrect:2},{questionCount:10}]){
      expect(reconcile(legacy,snapshot([{...row,scores:[{...scores[0],...change},...scores.slice(1)]}])).lgs[0].status).toBe('changed');
    }
  });
  it('flags repeated IDs, duplicate subjects, invalid counts and unknown labels',()=>{
    expect(reconcile({...legacy,results:[old,old]},snapshot()).lgs[0].status).toBe('duplicate');
    for(const change of [{section:'Matematik'},{correct:21},{section:'Bilinmeyen'}]){
      const bad = {...old,subjects:[{...subjects[0],subjectName:change.section??'Türkçe',correct:change.correct??1},...subjects.slice(1)]};
      expect(reconcile({...legacy,results:[bad]},snapshot()).lgs[0].status).toBe('invalid');
    }
  });
  it('does not claim loss beyond the 200 result limit',()=>{
    const next = snapshot(Array.from({length:200},(_,i)=>({...row,id:'other'+i})));
    expect(reconcile(legacy,{...next,resultCount:201}).lgs[0].status).toBe('unconfirmed');
  });
  it('keeps TYT, AYT and YDT separate even for the same LGS id',()=>{
    const types:YksType[]=['TYT','AYT','YDT'];
    const next = snapshot(types.map((examType,i)=>({...header,id:'r'+(i+1),examType,
      scores:YKS_SECTIONS[examType].map(s=>({section:s.key,correct:1,incorrect:0,questionCount:s.questions}))})),true);
    const result = reconcile(legacy,next);
    expect(result.lgs[0].status).toBe('unconfirmed');
    expect(result.yks.map(r=>[r.session,r.subjects.length])).toEqual([['TYT',4],['AYT',4],['YDT',1]]);
  });
});
