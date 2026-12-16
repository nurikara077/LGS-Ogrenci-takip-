import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';
import {parseResourcePreviewInput,parseResourceList,parseResourceDetail} from '../../src/utils/teacherSchoolResources.js';
export class TeacherResourcePreviewError extends Error{
 constructor(readonly status:400|403|502){super('Resource preview operation failed.');}
}
export async function runTeacherResourcePreview(sessionUserId:string,level:SchoolLevel,input:unknown){
 const actor=await requireSupabaseActor(sessionUserId);
 if(actor.role!=='TEACHER')throw new SupabaseActorAuthenticationError('Teacher required.');
 let payload;try{payload=parseResourcePreviewInput(input);}catch{throw new TeacherResourcePreviewError(400);}
 const {data,error}=await getSupabaseServerClient().rpc('education_teacher_resource_preview',{o:actor.organizationId,a:actor.id,l:level,p_resource:payload.resourceId});
 if(error)throw new TeacherResourcePreviewError(error.code==='42501'?403:502);
 try{return payload.resourceId===null?parseResourceList(data,level):parseResourceDetail(data,level,payload.resourceId);}
 catch{throw new TeacherResourcePreviewError(502);}
}
