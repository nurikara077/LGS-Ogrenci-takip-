import {describe, expect, it} from 'vitest';
import type {Notification} from '../types';
import {groupNotificationsForDisplay} from '../utils/notificationDisplay';

const notification = (id: string, overrides: Partial<Notification> = {}): Notification => ({
  id,
  userId: 'teacher-1',
  title: 'Ödev Onayınızı Bekliyor',
  message: 'Ezgi, Sayfa 11–17 çalışmasını tamamladı.',
  type: 'STUDY_RECORD_ENTERED',
  isRead: false,
  createdAt: '2026-10-16T18:38:00.000Z',
  relatedTaskId: 'task-1',
  ...overrides,
});

describe('notification display grouping', () => {
  it('groups identical notices and keeps the newest copy', () => {
    const older = notification('older', {createdAt: '2026-10-16T18:30:00.000Z'});
    const newer = notification('newer', {relatedTaskId: 'task-2'});

    const groups = groupNotificationsForDisplay([older, newer]);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({items: [older, newer], latest: newer});
  });

  it('keeps different tasks, users and announcements separate', () => {
    const groups = groupNotificationsForDisplay([
      notification('task-2', {relatedTaskId: 'task-2', message: 'Ezgi, Sayfa 18–23 çalışmasını tamamladı.'}),
      notification('other-user', {userId: 'teacher-2'}),
      notification('announcement-1', {type: 'ANNOUNCEMENT'}),
      notification('announcement-2', {type: 'ANNOUNCEMENT'}),
    ]);

    expect(groups).toHaveLength(4);
  });
});
