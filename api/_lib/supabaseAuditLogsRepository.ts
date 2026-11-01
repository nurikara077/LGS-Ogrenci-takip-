import type {AuditLog} from '../../src/types.js';
import {getSupabaseDailyTask} from './supabaseDailyTasksRepository.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor, type SupabaseActor} from './supabaseActor.js';

const PAGE_SIZE = 500;
const AUDIT_LOG_COLUMNS =
  'id,organization_id,user_id,action,entity_type,entity_id,payload,created_at';
const ACTOR_COLUMNS = 'id,organization_id,display_name,role,is_active';
const AUDIT_EVENT_TARGETS = new Map<string, string>([
  ['RESOURCE_CREATED', 'RESOURCE'],
  ['RESOURCE_UPDATED', 'RESOURCE'],
  ['RESOURCE_ARCHIVED', 'RESOURCE'],
  ['RESOURCE_DELETED', 'RESOURCE'],
  ['RESOURCE_ASSIGNED_TO_TEACHER', 'TEACHER_RESOURCE'],
  ['RESOURCE_UNASSIGNED_FROM_TEACHER', 'TEACHER_RESOURCE'],
  ['TEACHER_ARCHIVED', 'TEACHER'],
  ['TASK_REVISED', 'DAILY_TASK'],
  ['TASK_COPIED', 'DAILY_TASK'],
  ['TASK_VERIFIED', 'DAILY_TASK'],
  ['TASK_APPROVAL_REVOKED', 'DAILY_TASK'],
  ['TASK_REJECTED', 'DAILY_TASK'],
]);
const TEACHER_AUDIT_ACTIONS = new Set([
  'TASK_REVISED',
  'TASK_COPIED',
  'TASK_VERIFIED',
  'TASK_APPROVAL_REVOKED',
  'TASK_REJECTED',
]);

type Row = Record<string, unknown>;
type JsonValue = null | boolean | number | string | JsonValue[] | {[key: string]: JsonValue};

export class SupabaseAuditLogError extends Error {
  constructor(message: string, readonly status: 400 | 403 = 400) {
    super(message);
    this.name = 'SupabaseAuditLogError';
  }
}

function isRecord(value: unknown): value is Row {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new SupabaseAuditLogError(`${field} is required.`);
  }
  return value.trim();
}

function validatedJsonValue(value: unknown, field: string): JsonValue | undefined {
  if (value === undefined) return undefined;
  try {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) {
      throw new Error('not JSON');
    }
    return JSON.parse(serialized) as JsonValue;
  } catch {
    throw new SupabaseAuditLogError(`${field} must be valid JSON.`);
  }
}

function mapAuditLog(value: unknown): AuditLog {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.organization_id !== 'string'
    || typeof value.user_id !== 'string'
    || typeof value.action !== 'string'
    || typeof value.entity_type !== 'string'
    || typeof value.entity_id !== 'string'
    || typeof value.created_at !== 'string'
    || !isRecord(value.payload)
    || typeof value.payload.actorName !== 'string'
    || typeof value.payload.actorRole !== 'string') {
    throw new SupabaseAuditLogError('Supabase returned an invalid audit log.');
  }

  return {
    id: value.id,
    actorId: value.user_id,
    actorName: value.payload.actorName,
    actorRole: value.payload.actorRole,
    action: value.action,
    targetType: value.entity_type,
    targetId: value.entity_id,
    timestamp: value.created_at,
    ...('previousValue' in value.payload ? {previousValue: value.payload.previousValue} : {}),
    ...('newValue' in value.payload ? {newValue: value.payload.newValue} : {}),
    ...(typeof value.payload.note === 'string' ? {note: value.payload.note} : {}),
  };
}

async function readActorSnapshot(actor: SupabaseActor): Promise<{displayName: string}> {
  const {data, error} = await getSupabaseServerClient()
    .from('users')
    .select(ACTOR_COLUMNS)
    .eq('id', actor.id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (error) throw new Error('Audit actor lookup failed.');
  if (!isRecord(data)
    || data.id !== actor.id
    || data.organization_id !== actor.organizationId
    || data.role !== actor.role
    || data.is_active !== true
    || typeof data.display_name !== 'string'
    || !data.display_name.trim()) {
    throw new SupabaseAuditLogError('Active audit actor was not found.', 403);
  }
  return {displayName: data.display_name.trim()};
}

export async function listSupabaseAuditLogs(sessionUserId: string): Promise<AuditLog[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'STUDENT') return [];

  const logs: AuditLog[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = getSupabaseServerClient()
      .from('audit_logs')
      .select(AUDIT_LOG_COLUMNS)
      .eq('organization_id', actor.organizationId);
    if (actor.role === 'TEACHER') query = query.eq('user_id', actor.id);
    const {data, error} = await query
      .order('created_at', {ascending: false})
      .order('id', {ascending: false})
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Audit logs read failed.');
    if (!Array.isArray(data)) {
      throw new SupabaseAuditLogError('Supabase returned an invalid audit log list.');
    }
    logs.push(...data.map(mapAuditLog));
    if (data.length < PAGE_SIZE) return logs;
  }
}

export async function getSupabaseAuditLog(
  sessionUserId: string,
  auditLogId: string,
): Promise<AuditLog | null> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'STUDENT') return null;

  let query = getSupabaseServerClient()
    .from('audit_logs')
    .select(AUDIT_LOG_COLUMNS)
    .eq('id', requiredText(auditLogId, 'auditLogId'))
    .eq('organization_id', actor.organizationId);
  if (actor.role === 'TEACHER') query = query.eq('user_id', actor.id);
  const {data, error} = await query.maybeSingle();
  if (error) throw new Error('Audit log read failed.');
  return data ? mapAuditLog(data) : null;
}

export async function appendSupabaseAuditLog(
  sessionUserId: string,
  input: unknown,
): Promise<AuditLog> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'STUDENT') {
    throw new SupabaseAuditLogError('Students may not create audit logs.', 403);
  }
  if (!isRecord(input)) {
    throw new SupabaseAuditLogError('Audit event data is required.');
  }

  const action = requiredText(input.action, 'action');
  const entityType = requiredText(input.targetType, 'targetType');
  const entityId = requiredText(input.targetId, 'targetId');
  const expectedEntityType = AUDIT_EVENT_TARGETS.get(action);
  if (!expectedEntityType || entityType !== expectedEntityType) {
    throw new SupabaseAuditLogError('Unsupported audit action or target type.');
  }
  if (entityType === 'DAILY_TASK') {
    await getSupabaseDailyTask(sessionUserId, entityId);
  }
  if (actor.role === 'TEACHER' && !TEACHER_AUDIT_ACTIONS.has(action)) {
    throw new SupabaseAuditLogError('Teachers may only create task audit events.', 403);
  }
  const previousValue = validatedJsonValue(input.previousValue, 'previousValue');
  const newValue = validatedJsonValue(input.newValue, 'newValue');
  if (input.note !== undefined && input.note !== null && typeof input.note !== 'string') {
    throw new SupabaseAuditLogError('note must be a string.');
  }
  const note = typeof input.note === 'string' && input.note.trim()
    ? input.note.trim()
    : undefined;
  const {displayName} = await readActorSnapshot(actor);
  const payload: Row = {
    actorName: displayName,
    actorRole: actor.role,
    ...(previousValue !== undefined ? {previousValue} : {}),
    ...(newValue !== undefined ? {newValue} : {}),
    ...(note !== undefined ? {note} : {}),
  };

  const {data, error} = await getSupabaseServerClient()
    .from('audit_logs')
    .insert({
      organization_id: actor.organizationId,
      user_id: actor.id,
      action,
      entity_type: entityType,
      entity_id: entityId,
      payload,
    })
    .select(AUDIT_LOG_COLUMNS)
    .single();
  if (error) throw new Error('Audit log append failed.');
  return mapAuditLog(data);
}
