import type {Notification} from '../types.js';

export type NotificationDisplayGroup = {
  items: Notification[];
  latest: Notification;
};

function notificationKey(notification: Notification): string {
  return JSON.stringify([
    notification.userId,
    notification.type,
    notification.title.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR'),
    notification.message.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR'),
  ]);
}

export function groupNotificationsForDisplay(notifications: Notification[]): NotificationDisplayGroup[] {
  const groups = new Map<string, NotificationDisplayGroup>();

  for (const notification of notifications) {
    const key = notification.type === 'ANNOUNCEMENT'
      ? JSON.stringify([notificationKey(notification), notification.id])
      : notificationKey(notification);
    const group = groups.get(key);
    if (group) {
      group.items.push(notification);
      if (Date.parse(notification.createdAt) > Date.parse(group.latest.createdAt)) {
        group.latest = notification;
      }
    } else {
      groups.set(key, {items: [notification], latest: notification});
    }
  }

  return [...groups.values()].sort((a, b) =>
    Date.parse(b.latest.createdAt) - Date.parse(a.latest.createdAt));
}
