import {describe, expect, it} from 'vitest';
import {
  getClassTaskRecipientAvailability,
  selectActiveClassTaskRecipientIds,
} from '../utils/classTaskRecipients';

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
  it('rejects empty class-task recipient lists', () => {
    expect(() => selectActiveClassTaskRecipientIds(['student-1', 'student-2'], []))
      .toThrow('Ödev verilecek en az bir uygun öğrenci seçilmelidir.');
  });

  it('rejects students outside the active class roster, including inactive students', () => {
    const activeStudentIds = ['student-1', 'student-2'];
    const inactiveStudentId = 'inactive-student';
    const anotherClassStudentId = 'other-class-student';

    expect(() => selectActiveClassTaskRecipientIds(activeStudentIds, [anotherClassStudentId]))
      .toThrow('Sınıf ödevi yalnızca seçilen sınıfın aktif öğrencilerine verilebilir.');
    expect(() => selectActiveClassTaskRecipientIds(activeStudentIds, [inactiveStudentId]))
      .toThrow('Sınıf ödevi yalnızca seçilen sınıfın aktif öğrencilerine verilebilir.');
  });

  it('defaults to all active recipients and deduplicates explicitly selected IDs', () => {
    expect(selectActiveClassTaskRecipientIds(['student-1', 'student-2', 'student-2']))
      .toEqual(['student-1', 'student-2']);
    expect(selectActiveClassTaskRecipientIds(
      ['student-1', 'student-2'],
      ['student-2', 'student-2'],
    )).toEqual(['student-2']);
  });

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

  it('locks the topic after every active class recipient has received the same pages', () => {
    const allStudentsAssigned = getClassTaskRecipientAvailability({
      studentIds: ['student-1', 'student-2'],
      selectedStudentIds: ['student-1', 'student-2'],
      locks: [
        ...locks,
        {
          ...locks[0],
          taskId: 'second-existing-task',
          studentId: 'student-2',
        },
      ],
      resourceId: 'book-1',
      ranges: [{startPage: 10, endPage: 20}],
    });

    expect(allStudentsAssigned.lockedStudentIds).toEqual(new Set(['student-1', 'student-2']));
    expect(allStudentsAssigned.availableStudentIds).toEqual([]);
    expect(allStudentsAssigned.recipientStudentIds).toEqual([]);
    expect(allStudentsAssigned.hasAvailableStudents).toBe(false);
    expect(allStudentsAssigned.isPartial).toBe(false);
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
