import type {AssignmentBook} from './teacherSchoolAssignment';

// Search is intentionally tolerant of Turkish keyboard/case variants.
// IDs and authorized book objects are never changed.
export function foldAssignmentBookSearch(value:string):string{
 return value.normalize('NFC').toLocaleLowerCase('tr-TR').normalize('NFD')
  .replace(/\p{M}+/gu,'').replace(/ı/g,'i').trim();
}

export function filterAssignmentBooks(books:readonly AssignmentBook[],query:string):AssignmentBook[]{
 const tokens=foldAssignmentBookSearch(query).split(/\s+/).filter(Boolean);
 if(!tokens.length)return [...books];
 return books.filter(book=>{
  const text=foldAssignmentBookSearch([book.name,book.publisher??''].join(' '));
  return tokens.every(token=>text.includes(token));
 });
}
