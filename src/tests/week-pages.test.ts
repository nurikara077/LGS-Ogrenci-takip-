import {it,expect} from 'vitest';
import {loadWeek,weekOffset} from '../utils/weekPages';
import {parseStudentWeek,type StudentPortalTask} from '../utils/studentSchoolPortal';
import {parseWeekSnapshot} from '../utils/teacherSchoolLearning';
import type {HomeworkRow} from '../utils/teacherSchoolHomework';
import {weeklyPlan} from '../utils/homeworkSchedule';

const weekStart='2026-12-14',studentId='s',userId='u';
const signal=new AbortController().signal;
for(const educationLevel of ['HIGH_SCHOOL','MIDDLE_SCHOOL'] as const){
 for(const count of [501,1]){
  it(educationLevel+' returns every historical task: '+count,async()=>{
   const rows=Array.from({length:510},(_,i)=>({
    id:'t'+i,studentId,studentName:'Pupil',subjectName:'Math',resourceName:null,title:'Review',
    kind:'FREE_TASK',taskType:'FREE_TASK',taskDate:i<count?weekStart:'2026-12-21',
    dueDate:i<count?weekStart:'2026-12-21',status:'PLANNED',verificationStatus:'PENDING',
    completed:false,isCompleted:false,canApprove:false,canSubmit:false,tests:[],
    targetQuestions:null,targetMinutes:null,startPage:null,endPage:null
   }));
   const selected=rows.filter(t=>t.taskDate===weekStart);
   const page=(offset:number)=>({userId,educationLevel,weekStart,studentId,weekEnd:'2026-12-20',
    taskCount:selected.length,tasks:selected.slice(offset,offset+500)});
   const teacher=await loadWeek<HomeworkRow>(async offset=>
    parseWeekSnapshot(page(offset),educationLevel,{studentId,weekStart,offset}),signal);
   const student=await loadWeek<StudentPortalTask>(async offset=>
    parseStudentWeek(page(offset),userId,educationLevel,{weekStart,offset}),signal);
   const ids=selected.map(t=>t.id);
   expect(weeklyPlan(teacher.tasks,weekStart).get(weekStart)?.map(e=>e.task.id).sort()).toEqual([...ids].sort());
   expect(weeklyPlan(student.tasks,weekStart).get(weekStart)?.map(e=>e.task.id).sort()).toEqual([...ids].sort());
  });
 }
}
it('rejects invalid offsets, incomplete and duplicate pages',async()=>{
 for(const x of [-500,1,'500',null])expect(()=>weekOffset(x)).toThrow();
 await expect(loadWeek(async()=>({taskCount:501,tasks:[]}),signal)).rejects.toThrow();
 await expect(loadWeek(async()=>({taskCount:2,tasks:[{id:'x'},{id:'x'}]}),signal)).rejects.toThrow();
});
