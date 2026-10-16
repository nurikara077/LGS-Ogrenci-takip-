import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';
import type {Notification} from '../types';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {NotificationsModal} from '../components/common/NotificationsModal';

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

describe('notifications modal', () => {
  it('renders identical notices once and shows the number of grouped copies', () => {
    state.value = {
      notifications: [notification('one'), notification('two')],
      currentUser: {id: 'teacher-1'},
      markNotificationsAsRead: vi.fn(),
    };

    const html = renderToStaticMarkup(<NotificationsModal isOpen onClose={() => {}} />);

    expect(html.match(/Ezgi, Sayfa 11–17 çalışmasını tamamladı\./g)).toHaveLength(1);
    expect(html).toContain('2 tekrar');
    expect(html).toContain('1 bildirim');
  });
});
