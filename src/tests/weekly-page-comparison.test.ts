import {describe,it,expect} from 'vitest';
import {monthWeeks,weeklyPageComparison} from '../utils/weeklyPageComparison';
import type {StudyRecord} from '../types';
const record=(patch:Partial<StudyRecord>={})=>({studentId:'s',subjectId:'fen',resourceId:'book',recordDate:'2026-10-05',completedStartPage:1,completedEndPage:3,...patch} as StudyRecord);
describe('weekly solved page comparison',()=>{
 it('clips Monday to Sunday weeks at month boundaries',()=>{
   expect(monthWeeks(2026,10)[0]).toEqual({start:'2026-10-01',end:'2026-10-04'});
   expect(monthWeeks(2026,11)[0]).toEqual({start:'2026-11-01',end:'2026-11-01'});
 });
 it('counts distinct pages per resource and week, excluding deleted and other students or subjects',()=>{
   const data=weeklyPageComparison([record(),record({completedStartPage:2,completedEndPage:5}),record({resourceId:'other'}),record({isDeleted:true,completedEndPage:100}),record({studentId:'other',completedEndPage:100}),record({subjectId:'math',completedEndPage:100}),record({recordDate:'2026-11-02'})],'s','fen',2026);
   expect(data[1].ekim).toBe(8);expect(data[1].kasim).toBe(3);
   expect(data[5].ekim).toBeNull();
 });
});
