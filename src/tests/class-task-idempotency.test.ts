import {describe, expect, it} from 'vitest';
import {createClassTaskIdempotencyKey} from '../utils/classTaskIdempotency';

const assignments = [{
  teacherId: 'teacher-1',
  subjectId: 'math',
  resourceId: 'book-1',
  resourceTopicId: 'topic-1',
  taskDate: '2026-10-25',
  dueDate: '2026-10-31',
  taskType: 'TOPIC_TARGET' as const,
  startPage: 8,
  endPage: 29,
}];

describe('class task idempotency key', () => {
  it('is stable for the same actor, class, and assignment payload across retries', async () => {
    const first = await createClassTaskIdempotencyKey('teacher-user', 'class-1', assignments);
    const retry = await createClassTaskIdempotencyKey('teacher-user', 'class-1', assignments);

    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(retry).toBe(first);
  });

  it('changes when the actor, class, or task payload changes', async () => {
    const original = await createClassTaskIdempotencyKey('teacher-user', 'class-1', assignments);
    const otherClass = await createClassTaskIdempotencyKey('teacher-user', 'class-2', assignments);
    const otherPages = await createClassTaskIdempotencyKey('teacher-user', 'class-1', [{
      ...assignments[0],
      endPage: 30,
    }]);

    expect(otherClass).not.toBe(original);
    expect(otherPages).not.toBe(original);
  });
});
