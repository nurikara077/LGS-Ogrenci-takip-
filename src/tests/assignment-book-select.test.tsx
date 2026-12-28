import {it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {AssignmentBookSelect} from '../components/teacher/AssignmentBookSelect';

it('distinguishes publishers and marks only relevant books without disabling them',()=>{
 const base={name:'Fen',startPage:1,endPage:80};
 const books=[{...base,id:'a',publisher:'Bir',assignedStudentIds:['s1']},
  {...base,id:'b',publisher:'İki'},{...base,id:'c',publisher:null}];
 const show=(selectedIds?:string[])=>renderToStaticMarkup(
  <AssignmentBookSelect books={books} selectedIds={selectedIds} value="a" onChange={()=>{}}/>);
 expect(show()).toContain('Fen · Bir · Daha önce ödev verildi');
 expect(show()).toContain('Fen · İki</option>');
 expect(show()).toContain('Fen · Yayınevi belirtilmemiş');
 expect(show(['s1']).match(/#64748b/g)).toHaveLength(2);
 expect(show(['s1'])).not.toContain('disabled');
 expect(show(['s2'])).not.toContain('#64748b');
 expect(show([])).not.toContain('Daha önce');
});
