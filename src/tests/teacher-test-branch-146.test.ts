import {expect,it,vi} from 'vitest';
import {runTeacherHomeworkPreview} from '../../api/_lib/teacherHomeworkPreview';
import {parseAssignmentChoices} from '../utils/teacherSchoolAssignment';

const {rpc,eq}=vi.hoisted(()=>({rpc:vi.fn(),eq:vi.fn().mockReturnThis()}));
vi.mock('../../api/_lib/supabaseActor.js',()=>({
 requireSupabaseActor:async()=>({role:'TEACHER',id:'actor',organizationId:'org',isActive:true})
}));
vi.mock('../../api/_lib/supabase.js',()=>({
 getSupabaseServerClient:()=>({rpc,from:()=>({select:()=>({eq,data:[{id:'profile',branch_subject_id:'math'}]})})})
}));
const target={teacherId:'profile',recipientId:'class',recipientType:'CLASS',subjectId:'science'};
it.each(['MIDDLE_SCHOOL','HIGH_SCHOOL'] as const)('checks the active profile before test selection in %s',async level=>{
 eq.mockClear();
 const targets=['science','math'].map(subjectId=>({...target,subjectId,name:'A',subjectName:subjectId}));
 rpc.mockResolvedValueOnce({data:{educationLevel:level,targets}});
 const result=await runTeacherHomeworkPreview('actor',level,'teacher-school-assignment-options',{target:null,resourceId:null});
 expect(parseAssignmentChoices(result,level).map(c=>c.canAssignTests)).toEqual([false,true]);
 expect(eq.mock.calls).toEqual([['organization_id','org'],['user_id','actor'],['education_level',level],['is_active',true]]);
});
it('distinguishes a stale branch selection from other permission failures',async()=>{
 const id='12345678-1234-4234-8234-123456789012';
 const submit=()=>runTeacherHomeworkPreview('actor','MIDDLE_SCHOOL','teacher-school-assignment-create',{
  target,studentIds:['p'],resourceId:'book',taskType:'TEST_TARGET',requestId:id,title:null,taskDate:'2026-12-28',
  dueDate:'2026-12-28',controlDate:'2026-12-28',startPage:null,endPage:null,targetQuestions:null,targetMinutes:null,
  topicId:'pressure',testSelections:[{resourceTestId:id,expectedRevision:1}]
 });
 rpc.mockResolvedValueOnce({error:{code:'42501',message:'Test ödevi için branş eşleşmesi gerekli'}});
 await expect(submit()).rejects.toMatchObject({status:403,reason:'TEST_BRANCH_MISMATCH'});
 rpc.mockResolvedValueOnce({error:{code:'42501',message:'other'}});
 await expect(submit()).rejects.toMatchObject({status:403,reason:undefined});
});
