import {SCHOOL_LEVELS, schoolLevelForGrade, type SchoolLevel} from './schoolLevelScope.js';

export type PortalAccess = {
  assignedLevels: SchoolLevel[];
  grantedLevels: SchoolLevel[];
  allowedLevels: SchoolLevel[];
  defaultLevel: SchoolLevel | null;
  status: 'READY' | 'NO_ASSIGNMENTS';
};
export type PortalStudent = {
  id: string;
  name: string;
  className: string | null;
  gradeLevel: number | null;
  individuallyAssigned: boolean;
};
export type TeacherPortalSnapshot = {
  access: PortalAccess;
  educationLevel: SchoolLevel | null;
  studentCount: number;
  students: PortalStudent[];
  detail?: {id:string;schoolName?:string;studentNumber?:string;permittedPhone?:string;permittedParentPhone?:string};
};
export function isSchoolLevel(value: unknown): value is SchoolLevel {
  return value === 'MIDDLE_SCHOOL' || value === 'HIGH_SCHOOL';
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid portal payload');
  return value as Record<string, unknown>;
}
function levels(value: unknown): SchoolLevel[] {
  if (!Array.isArray(value) || !value.every(isSchoolLevel)) throw new Error('Invalid portal levels');
  const canonical = SCHOOL_LEVELS.filter(l => value.includes(l));
  if (canonical.length !== value.length || canonical.some((l,i) => l !== value[i])) throw new Error('Invalid portal level order');
  return canonical;
}
function same(a: SchoolLevel[], b: SchoolLevel[]) {
  return a.length === b.length && a.every((l,i) => l === b[i]);
}
export function parseTeacherPortalSnapshot(value: unknown, requested: SchoolLevel | null, studentId?:string): TeacherPortalSnapshot {
  const r = object(value);
  const a = object(r.access);
  const allowed = levels(a.allowedLevels);
  const defaultLevel = allowed[0] ?? null;
  const status = allowed.length ? 'READY' : 'NO_ASSIGNMENTS';
  if (!same(allowed, levels(a.assignedLevels)) || !same(allowed, levels(a.grantedLevels))
    || a.defaultLevel !== defaultLevel || a.status !== status) throw new Error('Inconsistent portal access');
  const educationLevel = requested ?? defaultLevel;
  if (r.educationLevel !== educationLevel || (educationLevel !== null && !allowed.includes(educationLevel))) throw new Error('Unexpected portal level');
  if (typeof r.studentCount !== 'number' || !Number.isSafeInteger(r.studentCount) || r.studentCount < 0
    || !Array.isArray(r.students) || r.students.length !== Math.min(r.studentCount,500)
    || (!educationLevel && r.studentCount !== 0)) throw new Error('Invalid portal students');
  const ids = new Set<string>();
  const students = r.students.map((raw): PortalStudent => {
    const s = object(raw);
    if (typeof s.id !== 'string' || !s.id.trim() || ids.has(s.id)
      || typeof s.name !== 'string' || !s.name.trim()
      || typeof s.individuallyAssigned !== 'boolean'
      || !(s.className === null || typeof s.className === 'string')
      || (s.className === null ? s.gradeLevel !== null || !s.individuallyAssigned
        : typeof s.gradeLevel !== 'number' || schoolLevelForGrade(s.gradeLevel) !== educationLevel)) throw new Error('Invalid portal student');
    ids.add(s.id);
    return {id:s.id,name:s.name,className:s.className as string|null,gradeLevel:s.gradeLevel as number|null,individuallyAssigned:s.individuallyAssigned};
  });
  let detail: TeacherPortalSnapshot['detail'];
  if (studentId && requested && ids.has(studentId) && r.detail != null) {
    const d=object(r.detail);
    if (d.id !== studentId) throw new Error('Invalid student detail');
    const field=(v:unknown)=>typeof v==='string'?v.trim()||undefined:undefined;
    detail={id:studentId,schoolName:field(d.schoolName),studentNumber:field(d.studentNumber),
      permittedPhone:field(d.permittedPhone),permittedParentPhone:field(d.permittedParentPhone)};
  }
  return {...(detail?{detail}:{}),access:{assignedLevels:allowed,grantedLevels:allowed,allowedLevels:allowed,defaultLevel,status},educationLevel,studentCount:r.studentCount,students};
}
