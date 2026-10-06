import {describe,it,expect} from 'vitest';
import {studentPageStatus} from '../utils/studentPageStatus';
import type {DailyTask} from '../types';
const task = (patch: Partial<DailyTask> = {}) => ({id:'t',studentId:'s',resourceId:'r',startPage:1,endPage:10,taskDate:'2026-10-01',dueDate:'2026-10-10',isCompleted:false,...patch} as DailyTask);
const status=(tasks:DailyTask[])=>studentPageStatus(tasks,[],'s','r',5,'2026-10-06').color;
describe('student matrix colors',()=>{
 it('uses the control date rather than assignment date for lateness',()=>{
   expect(status([task()])).toBe('WHITE');
   expect(status([task({dueDate:'2026-10-05'})])).toBe('RED');
 });
 it('keeps late submissions yellow until teacher verification',()=>{
   expect(status([task({isCompleted:true,status:'LATE_COMPLETED',verificationStatus:'PENDING'})])).toBe('YELLOW');
   expect(status([task({isCompleted:true,status:'LATE_COMPLETED',verificationStatus:'VERIFIED'})])).toBe('BLUE');
   expect(status([task({isCompleted:true,verificationStatus:'VERIFIED'})])).toBe('GREEN');
 });
 it('ignores deleted tasks and respects teacher rejection',()=>{
   expect(status([task({isDeleted:true,verificationStatus:'VERIFIED'})])).toBe('WHITE');
   expect(status([task({isCompleted:true,verificationStatus:'REJECTED'})])).toBe('RED');
 });
});
