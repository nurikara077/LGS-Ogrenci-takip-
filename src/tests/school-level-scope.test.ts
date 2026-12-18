import {test} from 'vitest';
import assert from 'node:assert/strict';
import {
  schoolLevelForGrade,
  resolveTeacherSchoolScope,
  resolveTeacherAccountSchoolScope,
  resolveActiveSchoolLevel,
  type TeacherSchoolScopeInput,
} from '../utils/schoolLevelScope';

function fixture(): TeacherSchoolScopeInput {
  return {
    teacher: {id: 'teacher-1', organizationId: 'org-a', isActive: true},
    classes: [
      {id: 'class-8', organizationId: 'org-a', gradeLevel: 8, isActive: true},
      {id: 'class-11', organizationId: 'org-a', gradeLevel: 11, isActive: true},
      {id: 'other-org', organizationId: 'org-b', gradeLevel: 12, isActive: true},
      {id: 'closed', organizationId: 'org-a', gradeLevel: 12, isActive: false},
    ],
    subjects: [
      {id: 'math', organizationId: 'org-a', isActive: true},
      {id: 'high-physics', organizationId: 'org-a', educationLevel: 'HIGH_SCHOOL', isActive: true},
      {id: 'inactive-subject', organizationId: 'org-a', isActive: false},
      {id: 'foreign-subject', organizationId: 'org-b', isActive: true},
    ],
    students: [
      {id: 'student-8', organizationId: 'org-a', classId: 'class-8', isActive: true},
      {id: 'student-11', organizationId: 'org-a', classId: 'class-11', isActive: true},
      {id: 'private-10', organizationId: 'org-a', educationLevel: 'HIGH_SCHOOL', isActive: true},
      {id: 'private-7', organizationId: 'org-a', educationLevel: 'MIDDLE_SCHOOL', isActive: true},
      {id: 'unknown', organizationId: 'org-a', isActive: true},
      {id: 'inactive', organizationId: 'org-a', educationLevel: 'HIGH_SCHOOL', isActive: false},
      {id: 'foreign', organizationId: 'org-b', educationLevel: 'HIGH_SCHOOL', isActive: true},
      {id: 'closed-student', organizationId: 'org-a', classId: 'closed', educationLevel: 'HIGH_SCHOOL', isActive: true},
    ],
    classRelations: [],
    studentRelations: [],
  };
}
const classRelation = (classId: string, overrides: Record<string, unknown> = {}) => ({
  teacherId: 'teacher-1', organizationId: 'org-a', subjectId: 'math', isActive: true, classId, ...overrides,
});
const privateRelation = (studentId: string, overrides: Record<string, unknown> = {}) => ({
  teacherId: 'teacher-1', organizationId: 'org-a', relationType: 'PRIVATE_TUTOR' as const, isActive: true, studentId, ...overrides,
});
test('only grades 5-8 and 9-12 are valid, not coerced or inferred', () => {
  for (const grade of [5,6,7,8]) assert.equal(schoolLevelForGrade(grade), 'MIDDLE_SCHOOL');
  for (const grade of [9,10,11,12]) assert.equal(schoolLevelForGrade(grade), 'HIGH_SCHOOL');
  for (const grade of [0,4,13,8.5,'11',null,undefined,NaN]) assert.equal(schoolLevelForGrade(grade), null);
});
test('only high school class opens high school by default', () => {
  const scope = resolveTeacherSchoolScope({...fixture(), classRelations: [classRelation('class-11')]});
  assert.deepEqual(scope.allowedLevels, ['HIGH_SCHOOL']);
  assert.equal(scope.defaultLevel, 'HIGH_SCHOOL');
  assert.deepEqual(scope.targets.HIGH_SCHOOL.studentIds, ['student-11']);
});
test('only middle school class opens middle school by default', () => {
  const scope = resolveTeacherSchoolScope({...fixture(), classRelations: [classRelation('class-8')]});
  assert.deepEqual(scope.allowedLevels, ['MIDDLE_SCHOOL']);
  assert.equal(scope.defaultLevel, 'MIDDLE_SCHOOL');
});
test('a class assignment grants level even before students are enrolled', () => {
  const scope = resolveTeacherSchoolScope({...fixture(), students: [], classRelations: [classRelation('class-11')]});
  assert.deepEqual(scope.targets.HIGH_SCHOOL, {classIds: ['class-11'], studentIds: []});
  assert.equal(scope.defaultLevel, 'HIGH_SCHOOL');
});
test('both school levels default to middle school and have disjoint targets', () => {
  const scope = resolveTeacherSchoolScope({...fixture(), classRelations: [classRelation('class-11'), classRelation('class-8')]});
  assert.deepEqual(scope.allowedLevels, ['MIDDLE_SCHOOL','HIGH_SCHOOL']);
  assert.equal(scope.defaultLevel, 'MIDDLE_SCHOOL');
  assert.deepEqual(scope.targets.MIDDLE_SCHOOL.studentIds, ['student-8']);
  assert.deepEqual(scope.targets.HIGH_SCHOOL.studentIds, ['student-11']);
});
test('classless private high school student grants high school without class assignment', () => {
  const scope = resolveTeacherSchoolScope({...fixture(), studentRelations: [privateRelation('private-10')]});
  assert.equal(scope.defaultLevel, 'HIGH_SCHOOL');
  assert.deepEqual(scope.targets.HIGH_SCHOOL, {classIds: [], studentIds: ['private-10']});
});
test('private middle school and high school class grant both levels', () => {
  const scope = resolveTeacherSchoolScope({...fixture(), classRelations: [classRelation('class-11')], studentRelations: [privateRelation('private-7')]});
  assert.deepEqual(scope.allowedLevels, ['MIDDLE_SCHOOL','HIGH_SCHOOL']);
});
test('a directly assigned student with a class uses class grade and does not grant the whole class', () => {
  const scope = resolveTeacherSchoolScope({...fixture(), studentRelations: [privateRelation('student-11')]});
  assert.deepEqual(scope.targets.HIGH_SCHOOL, {classIds: [], studentIds: ['student-11']});
});
test('no assignment means no available level, and unknown private level is not guessed', () => {
  assert.equal(resolveTeacherSchoolScope(fixture()).defaultLevel, null);
  const scope = resolveTeacherSchoolScope({...fixture(), studentRelations: [privateRelation('unknown')]});
  assert.equal(scope.defaultLevel, null);
  assert.deepEqual(scope.unclassifiedStudentIds, ['unknown']);
});
test('foreign, inactive, wrong-teacher, unknown-subject and missing assignments never grant scope', () => {
  const scope = resolveTeacherSchoolScope({...fixture(),
    classRelations: [
      classRelation('other-org'), classRelation('closed'), classRelation('missing'),
      classRelation('class-8', {teacherId: 'another'}), classRelation('class-11', {subjectId: 'science'}),
      classRelation('class-8', {isActive: false}), classRelation('class-11', {organizationId: 'org-b'}),
    ],
    studentRelations: [privateRelation('foreign'), privateRelation('inactive'), privateRelation('missing'),
      privateRelation('private-10', {isActive: false}), privateRelation('private-7', {teacherId: 'another'}),
      privateRelation('private-10', {organizationId: 'org-b'})],
  });
  assert.deepEqual(scope.allowedLevels, []);
});
test('broken and inactive class links do not fall back to a private level', () => {
  const scope = resolveTeacherSchoolScope({...fixture(), studentRelations: [privateRelation('closed-student')]});
  assert.equal(scope.defaultLevel, null);
  assert.deepEqual(scope.unclassifiedStudentIds, ['closed-student']);
});
test('duplicate class and direct relations do not duplicate target records', () => {
  const scope = resolveTeacherSchoolScope({...fixture(), classRelations: [classRelation('class-11'), classRelation('class-11')], studentRelations: [privateRelation('student-11'), privateRelation('student-11')]});
  assert.deepEqual(scope.targets.HIGH_SCHOOL, {classIds: ['class-11'], studentIds: ['student-11']});
});
test('inactive teacher never receives any level', () => {
  const input = fixture();
  const scope = resolveTeacherSchoolScope({...input, teacher: {...input.teacher, isActive: false}, classRelations: [classRelation('class-11')]});
  assert.deepEqual(scope.allowedLevels, []);
});
test('selection falls back to authorized level on revocation, defaults to middle on new login', () => {
  assert.equal(resolveActiveSchoolLevel(['HIGH_SCHOOL','MIDDLE_SCHOOL']), 'MIDDLE_SCHOOL');
  assert.equal(resolveActiveSchoolLevel(['HIGH_SCHOOL','MIDDLE_SCHOOL'], 'HIGH_SCHOOL'), 'HIGH_SCHOOL');
  assert.equal(resolveActiveSchoolLevel(['MIDDLE_SCHOOL'], 'HIGH_SCHOOL'), 'MIDDLE_SCHOOL');
  assert.equal(resolveActiveSchoolLevel([], 'HIGH_SCHOOL'), null);
});

test('staging class level must agree with grade and relation level', () => {
  const input = fixture();
  const classes = input.classes.map(item => item.id === 'class-11'
    ? {...item, educationLevel: 'MIDDLE_SCHOOL' as const} : item);
  assert.deepEqual(resolveTeacherSchoolScope({...input, classes, classRelations: [classRelation('class-11')]}).allowedLevels, []);
  assert.deepEqual(resolveTeacherSchoolScope({...input, classRelations: [classRelation('class-11', {educationLevel: 'MIDDLE_SCHOOL'})]}).allowedLevels, []);
});
test('a mismatched persisted student or direct relation level grants no student scope', () => {
  const input = fixture();
  const students = input.students.map(item => item.id === 'student-11'
    ? {...item, educationLevel: 'MIDDLE_SCHOOL' as const} : item);
  const mismatch = resolveTeacherSchoolScope({...input, students, classRelations: [classRelation('class-11')]});
  assert.deepEqual(mismatch.targets.HIGH_SCHOOL.studentIds, []);
  assert.deepEqual(mismatch.unclassifiedStudentIds, ['student-11']);
  const relationMismatch = resolveTeacherSchoolScope({...input,
    studentRelations: [privateRelation('private-10', {educationLevel: 'MIDDLE_SCHOOL'})]});
  assert.deepEqual(relationMismatch.allowedLevels, []);
});

test('an explicitly assigned active subject in the other level grants eligibility; invalid subjects do not', () => {
  const input = fixture();
  const scope = resolveTeacherSchoolScope({...input, classRelations: [
    classRelation('class-8'), classRelation('class-11', {subjectId: 'high-physics'}),
  ]});
  assert.deepEqual(scope.allowedLevels, ['MIDDLE_SCHOOL','HIGH_SCHOOL']);
  const wrongLevel = resolveTeacherSchoolScope({...input, classRelations: [
    classRelation('class-8', {subjectId: 'high-physics'}),
    classRelation('class-11', {subjectId: 'inactive-subject'}),
    classRelation('class-11', {subjectId: 'foreign-subject'}),
  ]});
  assert.deepEqual(wrongLevel.allowedLevels, []);
});

test('two active profiles for the same account retain both assigned levels', () => {
  const input = fixture();
  const scope = resolveTeacherAccountSchoolScope({
    ...input,
    teachers: [{...input.teacher, educationLevel:'MIDDLE_SCHOOL'},
      {...input.teacher, id:'teacher-high', educationLevel:'HIGH_SCHOOL'}],
    classRelations: [classRelation('class-8'),classRelation('class-11',{teacherId:'teacher-high',subjectId:'high-physics'})],
    studentRelations: [privateRelation('private-10',{teacherId:'teacher-high'})],
  });
  assert.deepEqual(scope.allowedLevels,['MIDDLE_SCHOOL','HIGH_SCHOOL']);
  assert.equal(scope.defaultLevel,'MIDDLE_SCHOOL');
  assert.deepEqual(scope.targets.HIGH_SCHOOL.studentIds,['private-10','student-11']);
});
test('a middle school teacher profile never grants high school even with a mismatched direct or class assignment', () => {
  const input = fixture();
  const scope = resolveTeacherAccountSchoolScope({...input,
    teachers:[{...input.teacher,educationLevel:'MIDDLE_SCHOOL'}],
    classRelations:[classRelation('class-11',{subjectId:'high-physics'})],
    studentRelations:[privateRelation('private-10')],
  });
  assert.deepEqual(scope.allowedLevels,[]);
  assert.deepEqual(scope.unclassifiedStudentIds,['private-10']);
});
