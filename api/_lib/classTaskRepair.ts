import {requireSupabaseAdminActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';
import {SupabaseDailyTaskError} from './supabaseDailyTasksRepository.js';

type JsonRecord = Record<string, unknown>;

const REPAIR_ERRORS: Record<string, {message: string; status: 400 | 403 | 409}> = {
  TASK_REPAIR_FORBIDDEN: {message: 'Bu işlem için etkin ADMIN yetkisi gerekir.', status: 403},
  TASK_REPAIR_INVALID_PLAN: {message: 'Onarım planı geçersiz veya kanıt bilgisi eksik.', status: 400},
  TASK_REPAIR_INVALID_ASSIGNMENT: {message: 'Onarım planındaki ödev satırı geçersiz.', status: 400},
  TASK_REPAIR_INVALID_PAGE: {message: 'Önizleme sayfalama bilgisi geçersiz.', status: 400},
  TASK_REPAIR_EVIDENCE_NOT_ATTESTED: {message: 'Onarım kaynağı yönetici tarafından doğrulanmamış.', status: 400},
  TASK_REPAIR_PLAN_STATE_OR_HASH_INVALID: {message: 'Plan kimliği, özeti veya işlem durumu geçersiz.', status: 409},
  TASK_REPAIR_PLAN_INTEGRITY_FAILED: {message: 'Onaylı onarım planının özeti değişmiş.', status: 409},
  TASK_REPAIR_CLASS_CHANGED: {message: 'Sınıf artık etkin değil veya kurumla eşleşmiyor.', status: 409},
  TASK_REPAIR_ROSTER_CHANGED: {message: 'Aktif sınıf listesi kanıtlanan listeyle aynı değil; hiçbir ödev eklenmedi.', status: 409},
  TASK_REPAIR_AUTHORIZATION_CHANGED: {message: 'Öğretmen ve sınıf yetkisi artık doğrulanmıyor.', status: 409},
  TASK_REPAIR_RESOURCE_MAPPING_CHANGED: {message: 'Kitap, konu veya kaynak ataması artık doğrulanmıyor.', status: 409},
  TASK_REPAIR_ASSIGNMENTS_OVERLAP: {message: 'Onarım planındaki sayfa aralıkları birbiriyle çakışıyor.', status: 409},
  TASK_REPAIR_COVERAGE_CHANGED: {message: 'Eksik satır listesi sınıfın mevcut kapsamıyla uyuşmuyor; hiçbir ödev eklenmedi.', status: 409},
  TASK_REPAIR_DELETED_TARGET: {message: 'Hedefte silinmiş ödev bulundu; silinmiş kayıtlar onarılmaz.', status: 409},
  TASK_REPAIR_PAGE_CONFLICT: {message: 'Hedef öğrencilerde sayfa çakışması var; hiçbir ödev eklenmedi.', status: 409},
  TASK_REPAIR_INSERT_COUNT_MISMATCH: {message: 'Eklenen kayıt sayısı planla uyuşmadı; işlem geri alındı.', status: 409},
  TASK_REPAIR_ALREADY_USED: {message: 'Genel ödev onarımı daha önce başarıyla tamamlandı.', status: 409},
};

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function requiredPlanObject(value: unknown, organizationId: string): JsonRecord {
  if (!isRecord(value) || value.organizationId !== organizationId) {
    throw new SupabaseDailyTaskError('Onarım planı kurumla eşleşmiyor.', 400);
  }
  return value;
}

function requiredPlanId(value: unknown): string {
  if (typeof value !== 'string' || !/^class-repair-plan-[0-9a-f-]{36}$/.test(value)) {
    throw new SupabaseDailyTaskError('Geçerli onarım planı kimliği gerekir.', 400);
  }
  return value;
}

function requiredPlanHash(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) {
    throw new SupabaseDailyTaskError('Geçerli plan özeti gerekir.', 400);
  }
  return value;
}

function errorCode(error: unknown): string | undefined {
  if (!isRecord(error) || typeof error.message !== 'string') return undefined;
  return error.message.match(/TASK_REPAIR_[A-Z0-9_]+/)?.[0];
}

function throwRpcError(error: unknown): never {
  const code = errorCode(error);
  const known = code ? REPAIR_ERRORS[code] : undefined;
  if (known) throw new SupabaseDailyTaskError(known.message, known.status);

  console.error('CLASS_TASK_REPAIR_RPC_FAILED', {
    code: isRecord(error) && typeof error.code === 'string' ? error.code : undefined,
    message: isRecord(error) && typeof error.message === 'string' ? error.message.slice(0, 200) : undefined,
  });
  throw new SupabaseDailyTaskError('Sınıf ödevi onarım işlemi tamamlanamadı.', 502);
}

function expectObjectResult(value: unknown, operation: string): JsonRecord {
  if (!isRecord(value)) {
    console.error('CLASS_TASK_REPAIR_INVALID_RPC_RESULT', {operation});
    throw new SupabaseDailyTaskError(
      'Onarım işlemi beklenmeyen sonuç döndürdü; denetim kaydını kontrol edin.',
      502,
    );
  }
  return value;
}

export async function previewClassTaskRepair(actorId: string, afterTaskId?: string): Promise<JsonRecord> {
  const actor = await requireSupabaseAdminActor(actorId);
  if (afterTaskId !== undefined && (typeof afterTaskId !== 'string' || afterTaskId.length > 200)) {
    throw new SupabaseDailyTaskError('Önizleme sayfalama bilgisi geçersiz.', 400);
  }
  const {data, error} = await getSupabaseServerClient().rpc('preview_class_task_repair', {
    p_actor_id: actor.id,
    p_organization_id: actor.organizationId,
    p_after_task_id: afterTaskId ?? null,
    p_limit: 250,
  });
  if (error) throwRpcError(error);

  const result = expectObjectResult(data, 'preview');
  if (
    result.organizationId !== actor.organizationId
    || !Array.isArray(result.batchReports)
    || typeof result.unlinkedTaskRowCountNotClassEvidence !== 'number'
    || !Array.isArray(result.unlinkedTaskRows)
    || typeof result.hasMoreUnlinkedTaskRows !== 'boolean'
    || (result.nextCursor !== null && typeof result.nextCursor !== 'string')
    || !Array.isArray(result.automaticRepairCandidates)
  ) {
    console.error('CLASS_TASK_REPAIR_INVALID_RPC_RESULT', {operation: 'preview'});
    throw new SupabaseDailyTaskError('Önizleme raporu beklenen biçimde değil.', 502);
  }
  return result;
}

export async function proposeClassTaskRepairPlan(
  actorId: string,
  input: unknown,
): Promise<JsonRecord> {
  const actor = await requireSupabaseAdminActor(actorId);
  const plan = requiredPlanObject(input, actor.organizationId);
  const {data, error} = await getSupabaseServerClient().rpc('propose_class_task_repair_plan', {
    p_actor_id: actor.id,
    p_organization_id: actor.organizationId,
    p_plan: plan,
  });
  if (error) throwRpcError(error);

  const result = expectObjectResult(data, 'propose');
  if (
    typeof result.planId !== 'string'
    || typeof result.planHash !== 'string'
    || result.status !== 'PROPOSED'
    || typeof result.expectedMissingCount !== 'number'
    || result.expectedMissingCount < 1
  ) {
    console.error('CLASS_TASK_REPAIR_INVALID_RPC_RESULT', {operation: 'propose'});
    throw new SupabaseDailyTaskError('Onarım planı beklenmeyen sonuç döndürdü.', 502);
  }
  return result;
}

export async function approveClassTaskRepairPlan(
  actorId: string,
  planIdValue: unknown,
  planHashValue: unknown,
): Promise<JsonRecord> {
  const actor = await requireSupabaseAdminActor(actorId);
  const planId = requiredPlanId(planIdValue);
  const planHash = requiredPlanHash(planHashValue);
  const {data, error} = await getSupabaseServerClient().rpc('approve_class_task_repair_plan', {
    p_actor_id: actor.id,
    p_organization_id: actor.organizationId,
    p_plan_id: planId,
    p_plan_hash: planHash,
  });
  if (error) throwRpcError(error);

  const result = expectObjectResult(data, 'approve');
  if (result.planId !== planId || result.planHash !== planHash || result.status !== 'APPROVED') {
    console.error('CLASS_TASK_REPAIR_INVALID_RPC_RESULT', {operation: 'approve'});
    throw new SupabaseDailyTaskError('Plan onayı beklenmeyen sonuç döndürdü.', 502);
  }
  return result;
}

async function recordExecutionFailure(
  actorId: string,
  organizationId: string,
  planId: string,
  planHash: string,
  code: string,
): Promise<void> {
  try {
    const {error} = await getSupabaseServerClient().rpc('record_class_task_repair_failure', {
      p_actor_id: actorId,
      p_organization_id: organizationId,
      p_plan_id: planId,
      p_plan_hash: planHash,
      p_error_code: code,
    });
    if (error) {
      console.error('CLASS_TASK_REPAIR_FAILURE_AUDIT_FAILED', {
        code: typeof error.code === 'string' ? error.code : undefined,
        message: typeof error.message === 'string' ? error.message.slice(0, 200) : undefined,
      });
    }
  } catch (error) {
    console.error('CLASS_TASK_REPAIR_FAILURE_AUDIT_FAILED', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
  }
}

export async function executeClassTaskRepairPlan(
  actorId: string,
  planIdValue: unknown,
  planHashValue: unknown,
): Promise<JsonRecord> {
  const actor = await requireSupabaseAdminActor(actorId);
  const planId = requiredPlanId(planIdValue);
  const planHash = requiredPlanHash(planHashValue);
  const {data, error} = await getSupabaseServerClient().rpc('execute_class_task_repair_plan', {
    p_actor_id: actor.id,
    p_organization_id: actor.organizationId,
    p_plan_id: planId,
    p_plan_hash: planHash,
  });
  if (error) {
    const code = errorCode(error) ?? 'TASK_REPAIR_RPC_FAILED';
    await recordExecutionFailure(actor.id, actor.organizationId, planId, planHash, code);
    throwRpcError(error);
  }

  const result = expectObjectResult(data, 'execute');
  if (
    result.planId !== planId
    || result.planHash !== planHash
    || result.status !== 'CONSUMED'
    || result.coverageVerified !== true
    || typeof result.expectedMissingCount !== 'number'
    || result.insertedCount !== result.expectedMissingCount
    || !Array.isArray(result.insertedTasks)
    || result.insertedTasks.length !== result.expectedMissingCount
  ) {
    console.error('CLASS_TASK_REPAIR_INVALID_RPC_RESULT', {operation: 'execute', planId});
    throw new SupabaseDailyTaskError(
      'Onarım sonucu doğrulanamadı; kayıt eklenmiş olabilir. Denetim raporunu inceleyin.',
      502,
    );
  }
  return result;
}
