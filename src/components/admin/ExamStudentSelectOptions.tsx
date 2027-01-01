import type {ExamStudentOption} from '../../utils/examStudentOptions';

export function ExamStudentSelectOptions({students}:{students:readonly ExamStudentOption[]}){
 return <>{students.map(student=><option key={student.id} value={student.id} disabled={student.ambiguous}>{student.label}</option>)}</>;
}
