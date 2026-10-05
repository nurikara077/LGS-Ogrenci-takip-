import {beforeEach, describe, expect, it, vi} from 'vitest';
const state = vi.hoisted(() => ({task: {} as Record<string, unknown>, inserted: null as Record<string, unknown> | null}));
vi.mock('../../api/_lib/supabaseActor', () => ({requireSupabaseActor: async () => ({id:'user',role:'STUDENT',organizationId:'org'})}));
vi.mock('../../api/_lib/studentResourceAssignments', () => ({listAuthorizedStudentResourceAssignments: async () => []}));
vi.mock('../../api/_lib/supabase', () => ({getSupabaseServerClient: () => ({from: (table: string) => {
  const query: any = {
    select: () => query, eq: () => query,
    insert: (row: Record<string, unknown>) => {state.inserted=row; return query;},
    maybeSingle: async () => ({error:null,data: table==='students'
      ? {id:'student',user_id:'user',organization_id:'org',is_active:true}
      : table==='tasks' ? state.task
      : {id:'book',organization_id:'org',is_deleted:false,is_archived:false}}),
    single: async () => ({error:null,data:{...state.inserted,created_at:'2026-10-05T10:00:00Z',updated_at:'2026-10-05T10:00:00Z'}}),
  }; return query;
}})}));
import {createSupabaseStudyRecord} from '../../api/_lib/supabaseStudyRecordsRepository';
describe('study record with homework but no book assignment',()=>{
  beforeEach(()=>{state.inserted=null;state.task={id:'task',organization_id:'org',student_id:'student',resource_id:'book',is_deleted:false,verification_status:'PENDING',start_page:7,end_page:31};});
  const input={dailyTaskId:'task',recordDate:'2026-10-05',actualQuestionCount:0,actualDurationMinutes:0,completedStartPage:7,completedEndPage:31};
  it('persists a page-based completion for the authorized homework',async()=>{
    const record=await createSupabaseStudyRecord('user',input);
    expect(record.completedStartPage).toBe(7);expect(record.completedEndPage).toBe(31);
    expect(record.actualQuestionCount).toBe(0);expect(record.actualDurationMinutes).toBe(0);
  });
  it('rejects pages outside homework before writing',async()=>{
    await expect(createSupabaseStudyRecord('user',{...input,completedEndPage:32})).rejects.toThrow('ödev kapsamının dışında');
    expect(state.inserted).toBeNull();
  });
  it('rejects another student’s task before writing',async()=>{
    state.task.student_id='other';
    await expect(createSupabaseStudyRecord('user',input)).rejects.toThrow('Task is not available');
    expect(state.inserted).toBeNull();
  });
});
