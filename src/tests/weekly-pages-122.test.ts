import {expect,it,vi} from 'vitest';
import {loadWeek} from '../utils/weeklyPages';
import {parseStudentWeek,parseStudentWeekInput} from '../utils/studentSchoolPortal';

const tasks=Array.from({length:501},(_,i)=>({id:String(i)}));
const first={taskCount:501,tasks:tasks.slice(0,500)};
const input={weekStart:'2026-12-21',page:0};

it('loads every page in order and stops at the exact task count',async()=>{
 for(const taskCount of [0,1,500,501]){
  const read=vi.fn(async(page:number)=>({taskCount,tasks:tasks.slice(page*500,Math.min(taskCount,(page+1)*500))}));
  const result=await loadWeek(read,new AbortController().signal);
  expect(result.tasks).toEqual(tasks.slice(0,taskCount));
  expect(read).toHaveBeenCalledTimes(taskCount>500?2:1);
 }
});
it('rejects partial, duplicate and changed pages',async()=>{
 for(const last of [{taskCount:501,tasks:[]},{taskCount:501,tasks:[tasks[0]]},{taskCount:502,tasks:tasks.slice(0,2)}]){
  await expect(loadWeek(async page=>page?last:first,new AbortController().signal)).rejects.toThrow();
 }
});
it('discards a response after changing weeks',async()=>{
 const c=new AbortController();
 const read=vi.fn(async()=>{c.abort();return first;});
 await expect(loadWeek(read,c.signal)).rejects.toThrow();
 expect(read).toHaveBeenCalledTimes(1);
});
it('checks the returned week, student, level and page',()=>{
 const data={...input,userId:'u',studentId:'s',educationLevel:'HIGH_SCHOOL',taskCount:0,tasks:[]};
 const parse=(v:unknown)=>parseStudentWeek(v,'u','HIGH_SCHOOL',input,'s');
 expect(parse(data)).toEqual(data);
 for(const patch of [{studentId:'other'},{educationLevel:'MIDDLE_SCHOOL'},{weekStart:'2026-12-14'},{page:1},{userId:'other'}])
  expect(()=>parse({...data,...patch})).toThrow();
 for(const patch of [{page:-1},{page:1.5},{studentId:'s'},{weekStart:'2026-12-22'}])
  expect(()=>parseStudentWeekInput({...input,...patch})).toThrow();
});
