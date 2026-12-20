import {describe,expect,it} from 'vitest';
import {examBreakdown,type YksType} from '../utils/teacherSchoolExams';
import {parseYksMappedRows,suggestYksMapping,yksColumns} from '../utils/yksFileImport';

describe('YKS import and shared panel totals',()=>{
 const cases:[YksType,string[],number,number,number,number][]=[
  ['TYT',['32','4','15','3','30','8','14','5'],91,20,9,86],
  ['AYT',['','','','','30','6','24','4'],54,10,16,51.5],
  ['YDT',['58','15'],58,15,7,54.25]
 ];
 for(const [type,values,correct,incorrect,blank,net] of cases)it(type,()=>{
  const header=yksColumns(type).map(c=>c.label);
  const [row]=parseYksMappedRows({name:type,rows:[header,['007','Test Öğrenci',...values]]},0,1,
    suggestYksMapping(header,type),type,[{id:'s',studentNumber:'007',name:'Test Öğrenci',className:null}]);
  expect(examBreakdown(type,row.scores)).toMatchObject({correct,incorrect,blank,net});
 });
});
