import {describe, expect, it} from 'vitest';
import type {Resource, StudentResource} from '../types';
import {activeStudentBooks} from '../utils/activeStudentBooks';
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
});
