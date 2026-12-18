import {describe,it,expect} from 'vitest';
import {parseLifecycleDirectory,parseLifecycleMutation,parseLifecycleResult,passwordForLifecycle} from '../utils/adminLifecycle';
const H='HIGH_SCHOOL',M='MIDDLE_SCHOOL',requestId='12345678-1234-4234-8234-123456789012',expectedVersion='a'.repeat(64);
const base={requestId,entityId:'pupil',expectedVersion};
const transfer={...base,operation:'TRANSFER_STUDENT',targetLevel:H,targetClassId:'9-A',studentNumber:'55'};
const dir={educationLevel:M,kind:'STUDENTS',allowedLevels:[M,H],entryCount:1,entries:[{id:'pupil',name:'Pupil',info:'8-A',active:true,accountActive:true,version:expectedVersion,classId:'8-A',studentNumber:'55',operations:['TRANSFER_STUDENT','RESET_STUDENT_PASSWORD']}],destinationCount:1,destinations:[{id:'9-A',name:'9-A',educationLevel:H,gradeLevel:9,academicYear:'2026-2027'}]};
describe('admin lifecycle',()=>{
 it('checks school and both grants for transfer',()=>{expect(parseLifecycleDirectory(dir,M,'STUDENTS').entries[0].operations).toContain('TRANSFER_STUDENT');expect(()=>parseLifecycleDirectory({...dir,allowedLevels:[M]},M,'STUDENTS')).toThrow();expect(()=>parseLifecycleDirectory(dir,H,'STUDENTS')).toThrow();});
 it('rejects wrong-grade destination and malformed record count',()=>{expect(()=>parseLifecycleDirectory({...dir,destinationCount:2},M,'STUDENTS')).toThrow();expect(()=>parseLifecycleDirectory({...dir,destinations:[{...dir.destinations[0],gradeLevel:8}]},M,'STUDENTS')).toThrow();});
 it('validates opposite-level transfer and no forged identity field',()=>{expect(parseLifecycleMutation(transfer,M).operation).toBe('TRANSFER_STUDENT');expect(()=>parseLifecycleMutation({...transfer,targetLevel:M},M)).toThrow();expect(()=>parseLifecycleMutation({...transfer,userId:'forged'},M)).toThrow();});
 it('validates strong temporary password and same-level reactivation',()=>{expect(passwordForLifecycle('Aa2!long-Temporary')).toBe('Aa2!long-Temporary');expect(()=>passwordForLifecycle('12345')).toThrow();expect(()=>parseLifecycleMutation({...transfer,operation:'REACTIVATE_STUDENT',temporaryPassword:'Aa2!long-Temporary'},M)).toThrow();});
 it('rejects unexpected transfer result and binds receipt',()=>{const p=parseLifecycleMutation(transfer,M);const result={educationLevel:M,requestId,operation:p.operation,entityId:p.entityId,newStudentId:'new',replayed:false};expect(parseLifecycleResult(result,M,p).newStudentId).toBe('new');expect(()=>parseLifecycleResult({...result,newStudentId:'pupil'},M,p)).toThrow();});
});
