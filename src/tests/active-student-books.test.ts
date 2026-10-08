import {describe, expect, it} from 'vitest';
import type {ClassResourceAssignment, Resource, StudentResource} from '../types';
import {activeStudentBooks, assignedStudentBookIds, studentAssignedBooks} from '../utils/activeStudentBooks';
const book = (id: string, patch: Partial<Resource> = {}) => ({id, title: id, status: 'ACTIVE', ...patch} as Resource);
const assignment = (id: string, resourceId: string, patch: Partial<StudentResource> = {}) => ({id, resourceId, studentId: 'student-1', status: 'ACTIVE', isActive: true, ...patch} as StudentResource);
describe('active student book lists', () => {
  it('excludes unavailable, deleted, archived, inactive, and other-student books', () => {
    const rows = [assignment('a', 'available'), assignment('b', 'missing'), assignment('c', 'deleted'), assignment('d', 'archived'), assignment('e', 'available', {isActive: false}), assignment('f', 'available', {studentId: 'student-2'}), assignment('g', 'available', {status: 'PAUSED'})];
    const resources = [book('available'), book('deleted', {isDeleted: true}), book('archived', {isArchived: true})];
    expect(activeStudentBooks(rows, resources, 'student-1').map((row) => row.id)).toEqual(['a']);
    expect(rows).toHaveLength(7);
  });
  it('counts a book once across repeated assignment paths without deleting history', () => {
    const rows = [assignment('individual', 'available'), assignment('class', 'available')];
    expect(activeStudentBooks(rows, [book('available')], 'student-1')).toEqual([rows[0]]);
    expect(rows).toHaveLength(2);
  });
  it('includes active class-assigned books for the matching student class', () => {
    const classAssignment = (id: string, classId: string, resourceId: string, isActive = true) => ({
      id, classId, resourceId, isActive,
    }) as ClassResourceAssignment;
    const resources = [book('individual'), book('class-book'), book('other-class'), book('archived', {isArchived: true})];
    const rows = [assignment('individual-assignment', 'individual')];
    const classAssignments = [
      classAssignment('same-class', 'class-1', 'class-book'),
      classAssignment('other-class', 'class-2', 'other-class'),
      classAssignment('inactive', 'class-1', 'other-class', false),
      classAssignment('archived', 'class-1', 'archived'),
    ];

    expect([...assignedStudentBookIds(rows, classAssignments, resources, 'student-1', 'class-1')])
      .toEqual(['individual', 'class-book']);
  });
  it('keeps completed and paused assigned books visible in the student library', () => {
    const rows = [
      assignment('active', 'active'),
      assignment('completed', 'completed', {status: 'COMPLETED'}),
      assignment('paused', 'paused', {status: 'PAUSED'}),
      assignment('inactive', 'inactive', {isActive: false}),
    ];
    const resources = ['active', 'completed', 'paused', 'inactive'].map((id) => book(id));

    expect(studentAssignedBooks(rows, resources, 'student-1').map((row) => row.resourceId))
      .toEqual(['active', 'completed', 'paused']);
    expect([...assignedStudentBookIds(rows, [], resources, 'student-1')])
      .toEqual(['active', 'completed', 'paused']);
  });
});
