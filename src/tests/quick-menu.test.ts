import {describe, expect, it} from 'vitest';
import {getQuickMenuStudents} from '../utils/quickMenu';
import {Class, StudentProfile, TeacherStudentRelation, User} from '../types';

const users: User[] = [
  {
    id: 'student-class',
    email: 'class@tarhankoleji.k12.tr',
    fullName: 'Sınıf Öğrencisi',
    role: 'STUDENT',
    createdAt: '',
    isActive: true,
    mustChangePassword: false,
  },
  {
    id: 'demo-bry1',
    email: 'bry1@tarhankoleji.k12.tr',
    fullName: 'demo bry1',
    role: 'STUDENT',
    createdAt: '',
    isActive: true,
    mustChangePassword: false,
  },
  {
    id: 'demo-bry2',
    email: 'bry2@tarhankoleji.k12.tr',
    fullName: 'demo bry2',
    role: 'STUDENT',
    createdAt: '',
    isActive: true,
    mustChangePassword: false,
  },
];

const profiles: StudentProfile[] = [
  {id: 'profile-class', userId: 'student-class', classId: 'class-8a'},
  {id: 'profile-bry1', userId: 'demo-bry1'},
  {id: 'profile-bry2', userId: 'demo-bry2', classId: 'missing-class'},
];

const classes: Class[] = [{
  id: 'class-8a',
  organizationId: 'kurum-1',
  name: '8-A',
  gradeLevel: 8,
  academicYear: '2026',
}];

describe('Hızlı Menü öğrenci filtresi', () => {
  it('yalnız gerçek sınıf kaydı olan öğrencileri gösterir', () => {
    expect(getQuickMenuStudents(users, profiles, classes).map((user) => user.id))
      .toEqual(['student-class']);
  });

  it('PRIVATE_TUTOR ilişkili öğrencileri hızlı menüden çıkarır', () => {
    const relations: TeacherStudentRelation[] = [{
      id: 'relation-private',
      teacherId: 'teacher-1',
      studentId: 'profile-class',
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    }];

    expect(getQuickMenuStudents(users, profiles, classes, relations)).toEqual([]);
  });
});
