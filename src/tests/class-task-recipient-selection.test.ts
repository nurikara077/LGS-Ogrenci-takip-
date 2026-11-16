import {describe, expect, it} from 'vitest';
import {getClassTaskRecipientAvailability} from '../utils/classTaskRecipients';

const locks = [{
  taskId: 'existing-task',
  studentId: 'student-1',
  resourceId: 'book-1',
  startPage: 10,
  endPage: 20,
  taskDate: '2026-11-15',
  isCompleted: false,
}];

describe('class task recipient selection', () => {
  it('keeps already-assigned students out while retaining eligible selected recipients', () => {
    const availability = getClassTaskRecipientAvailability({
      studentIds: ['student-1', 'student-2'],
      selectedStudentIds: ['student-1', 'student-2'],
      locks,
      resourceId: 'book-1',
      ranges: [{startPage: 15, endPage: 25}],
    });

    expect(availability.lockedStudentIds).toEqual(new Set(['student-1']));
    expect(availability.recipientStudentIds).toEqual(['student-2']);
    expect(availability.isPartial).toBe(true);
  });

  it('does not lock recipients for another resource or a non-overlapping page range', () => {
    const availability = getClassTaskRecipientAvailability({
      studentIds: ['student-1', 'student-2'],
      selectedStudentIds: ['student-1', 'student-2'],
      locks,
      resourceId: 'book-1',
      ranges: [{startPage: 21, endPage: 25}],
    });

    const otherResource = getClassTaskRecipientAvailability({
      studentIds: ['student-1', 'student-2'],
      selectedStudentIds: ['student-1', 'student-2'],
      locks,
      resourceId: 'book-2',
      ranges: [{startPage: 15, endPage: 25}],
    });

    expect(availability.recipientStudentIds).toEqual(['student-1', 'student-2']);
    expect(otherResource.recipientStudentIds).toEqual(['student-1', 'student-2']);
    expect(availability.isPartial).toBe(false);
  });

  it('does not return an unchecked student as a recipient', () => {
    const availability = getClassTaskRecipientAvailability({
      studentIds: ['student-1', 'student-2'],
      selectedStudentIds: ['student-1'],
      locks: [],
      resourceId: 'book-1',
      ranges: [{startPage: 10, endPage: 20}],
    });

    expect(availability.recipientStudentIds).toEqual(['student-1']);
  });
});
