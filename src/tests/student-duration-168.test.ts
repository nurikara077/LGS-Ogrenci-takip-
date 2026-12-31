import {describe,expect,it} from 'vitest';
import {studentDuration} from '../utils/studentDuration';

const today='2027-01-01';
const task=(id:string,targetMinutes:number|null,taskDate=today)=>({id,targetMinutes,taskDate});
const day={start:today,minutes:30,partial:false};
const snapshot={today,tasks:[task('a',60)],taskCount:1};

describe('168 duration goals',()=>{
  it('leaves the ratio unavailable without a positive goal',()=>{
    for(const target of [null,0,-1]){
      expect(studentDuration({...snapshot,tasks:[task('a',target)]},day)).toMatchObject({target:0,actual:30,percent:null});
    }
  });
  it('counts each assigned duration once within inclusive boundaries',()=>{
    const tasks=[task('next',50,'2027-01-02'),task('a',10),task('a',10),task('b',20,'2026-12-28'),task('old',30,'2026-12-27')];
    expect(studentDuration({today,tasks,taskCount:5},{...day,start:'2026-12-28'})).toMatchObject({target:30,percent:100});
  });
  it('distinguishes zero work, partial progress and overachievement',()=>{
    for(const [minutes,percent] of [[0,0],[30,50],[60,100],[90,100]]){
      expect(studentDuration(snapshot,{...day,minutes})).toMatchObject({actual:minutes,percent});
    }
    expect(studentDuration({...snapshot,tasks:[task('a',500)]},{...day,minutes:499}).percent).toBe(99);
  });
  it('suppresses percentages when either source is incomplete',()=>{
    expect(studentDuration(snapshot,{...day,partial:true}).percent).toBeNull();
    expect(studentDuration({...snapshot,taskCount:501},day).percent).toBeNull();
    expect(studentDuration({...snapshot,taskCount:501,tasks:[task('a',60),task('b',60,'2026-12-31')]},day).percent).toBe(50);
  });
});
