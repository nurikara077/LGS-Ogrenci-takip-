import type {Notification} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor} from './supabaseActor.js';

const PAGE_SIZE = 500;
const NOTIFICATION_COLUMNS = 'id,organization_id,user_id,type,title,message,is_read,read_at,created_at';
const ALLOWED_TYPES = new Set([
  'NEW_TASK',
  'TASK_COMPLETED',
  'TASK_OVERDUE',
  'STUDY_RECORD_ENTERED',
  'ANNOUNCEMENT',
]);

export class SupabaseNotificationError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 = 400) {
    super(message);
    this.name = 'SupabaseNotificationError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function mapNotification(value: unknown): Notification {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.user_id !== 'string'
    || typeof value.type !== 'string'
    || !ALLOWED_TYPES.has(value.type)
    || typeof value.title !== 'string'
    || (value.message !== null && typeof value.message !== 'string')
    || typeof value.is_read !== 'boolean'
    || typeof value.created_at !== 'string') {
    throw new SupabaseNotificationError('Supabase returned an invalid notification.');
  }
  const message = typeof value.message === 'string' ? value.message : '';
  return {
    id: value.id,
    userId: value.user_id,
    title: value.title,
    message,
    type: value.type as Notification['type'],
    isRead: value.is_read,
    createdAt: value.created_at,
  };
}

export async function listSupabaseNotifications(sessionUserId: string): Promise<Notification[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  const supabase = getSupabaseServerClient();
  const rows: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const {data, error} = await supabase
      .from('notifications')
      .select(NOTIFICATION_COLUMNS)
      .eq('organization_id', actor.organizationId)
      .eq('user_id', actor.id)
      .order('created_at', {ascending: false})
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Notifications read failed.');
    if (!Array.isArray(data)) throw new SupabaseNotificationError('Supabase returned an invalid notification list.');
    for (const row of data) {
      if (!isRecord(row)) throw new SupabaseNotificationError('Supabase returned an invalid notification.');
      rows.push(row);
    }
    if (data.length < PAGE_SIZE) break;
  }
  return rows.map(mapNotification);
}

export type CreateSupabaseNotificationInput = {
  userId: string;
  title: string;
  message?: string;
  type: string;
};

// The actor creating a notification (e.g. a teacher assigning a task, or a
// student submitting a study record) is not necessarily the recipient. The
// recipient must still be verified as an active user in the same
// organization before an insert is attempted; organization_id is always
// server-derived from the actor, never trusted from client input.
export async function createSupabaseNotification(
  sessionUserId: string,
  input: CreateSupabaseNotificationInput,
): Promise<Notification> {
  const actor = await requireSupabaseActor(sessionUserId);
  const userId = input.userId?.trim();
  const title = input.title?.trim();
  if (!userId) throw new SupabaseNotificationError('userId is required.');
  if (!title) throw new SupabaseNotificationError('title is required.');
  if (!ALLOWED_TYPES.has(input.type)) throw new SupabaseNotificationError('type is invalid.');

  const supabase = getSupabaseServerClient();
  const {data: recipient, error: recipientError} = await supabase
    .from('users')
    .select('id,organization_id,is_active')
    .eq('id', userId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (recipientError) throw new Error('Notification recipient lookup failed.');
  if (!isRecord(recipient)
    || recipient.id !== userId
    || recipient.organization_id !== actor.organizationId
    || recipient.is_active !== true) {
    throw new SupabaseNotificationError('Notification recipient was not found in the active organization.', 404);
  }

  const notificationId = `notif-${crypto.randomUUID()}`;
  const {data, error} = await supabase
    .from('notifications')
    .insert({
      id: notificationId,
      organization_id: actor.organizationId,
      user_id: userId,
      type: input.type,
      title,
      message: input.message?.trim() || null,
      is_read: false,
    })
    .select(NOTIFICATION_COLUMNS)
    .single();
  if (error || !isRecord(data) || data.id !== notificationId || data.user_id !== userId) {
    throw new Error('Notification creation failed.');
  }
  return mapNotification(data);
}

export async function markSupabaseNotificationRead(
  sessionUserId: string,
  notificationId: string,
): Promise<Notification> {
  const actor = await requireSupabaseActor(sessionUserId);
  const normalizedId = notificationId?.trim();
  if (!normalizedId) throw new SupabaseNotificationError('notificationId is required.');

  const {data, error} = await getSupabaseServerClient()
    .from('notifications')
    .update({is_read: true, read_at: new Date().toISOString()})
    .eq('id', normalizedId)
    .eq('organization_id', actor.organizationId)
    .eq('user_id', actor.id)
    .select(NOTIFICATION_COLUMNS)
    .maybeSingle();
  if (error) throw new Error('Notification update failed.');
  if (!isRecord(data) || data.id !== normalizedId || data.user_id !== actor.id) {
    throw new SupabaseNotificationError('Notification was not found for the authenticated user.', 404);
  }
  return mapNotification(data);
}

export async function markAllSupabaseNotificationsRead(sessionUserId: string): Promise<number> {
  const actor = await requireSupabaseActor(sessionUserId);
  const {data, error} = await getSupabaseServerClient()
    .from('notifications')
    .update({is_read: true, read_at: new Date().toISOString()})
    .eq('organization_id', actor.organizationId)
    .eq('user_id', actor.id)
    .eq('is_read', false)
    .select('id');
  if (error) throw new Error('Notifications bulk update failed.');
  return Array.isArray(data) ? data.length : 0;
}
