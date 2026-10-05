import {describe,it,expect} from 'vitest';
import {taskAllowsStudyPages} from '../../api/_lib/studyTaskPageScope';
const task={resource_id:'book',student_id:'student',is_deleted:false,verification_status:'PENDING',start_page:7,end_page:31};
describe('task-backed study record scope',()=>{
  it('allows the assigned homework pages without granting whole-book access',()=>{
    expect(taskAllowsStudyPages(task,'book','student',7,31)).toBe(true);
    expect(taskAllowsStudyPages(task,'book','student',10,12)).toBe(true);
  });
  it.each([[6,31],[7,32],[20,10],[null,null],[7.5,12]])('rejects invalid or out-of-task pages %s-%s',(start,end)=>{
    expect(taskAllowsStudyPages(task,'book','student',start,end)).toBe(false);
  });
  it('rejects other students, books, missing, deleted and verified tasks',()=>{
    expect(taskAllowsStudyPages(task,'other','student',7,31)).toBe(false);
    expect(taskAllowsStudyPages(task,'book','other',7,31)).toBe(false);
    expect(taskAllowsStudyPages(undefined,'book','student',7,31)).toBe(false);
    expect(taskAllowsStudyPages({...task,is_deleted:true},'book','student',7,31)).toBe(false);
    expect(taskAllowsStudyPages({...task,verification_status:'VERIFIED'},'book','student',7,31)).toBe(false);
  });
});
