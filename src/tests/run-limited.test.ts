import {describe,it,expect} from 'vitest';
import {runLimited} from '../utils/runLimited';
describe('bounded bulk work',()=>{
 it('processes each student once without exceeding the concurrency limit',async()=>{
  let active=0,max=0;const completed:number[]=[];
  await runLimited(Array.from({length:18},(_,i)=>i),4,async(i)=>{active++;max=Math.max(max,active);await new Promise(resolve=>setTimeout(resolve,2));completed.push(i);active--;});
  expect(max).toBe(4);expect(completed.sort((a,b)=>a-b)).toEqual(Array.from({length:18},(_,i)=>i));
 });
 it('allows per-student failures to be collected while remaining students finish',async()=>{
  const ok:number[]=[],failed:number[]=[];
  await runLimited([1,2,3],2,async(i)=>{try {if(i===2)throw new Error('failed');ok.push(i);}catch {failed.push(i);}});
  expect(ok.sort()).toEqual([1,3]);expect(failed).toEqual([2]);
 });
 it('handles an empty group',async()=>{let calls=0;await runLimited([],4,async()=>{calls++;});expect(calls).toBe(0);});
});
