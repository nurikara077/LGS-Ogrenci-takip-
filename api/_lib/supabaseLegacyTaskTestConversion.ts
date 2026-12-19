import {createHmac, timingSafeEqual} from 'node:crypto';
import type {SupabaseActor} from './supabaseActor.js';
import {homeworkObject, homeworkRpc, homeworkText, testSelections, TestHomeworkError} from './supabaseTestHomeworkRepository.js';

function previewSignature(actor: SupabaseActor, fingerprint: string, expiresAt: number): Buffer {
  const secret = process.env.TEST_HOMEWORK_CONVERSION_SECRET;
  if (!secret || secret.length < 32) throw new TestHomeworkError('Dönüşüm doğrulaması yapılandırılmadı.', 503);
  return createHmac('sha256', secret)
    .update(JSON.stringify([actor.organizationId, actor.id, fingerprint, expiresAt])).digest();
}

export async function runLegacyTestConversion(actor: SupabaseActor, step: string, input: Record<string, unknown>) {
  if (actor.role === 'STUDENT') throw new TestHomeworkError('Dönüşüm için yetkiniz bulunmuyor.', 403);
  const taskId = homeworkText(input.taskId);
  const scope = {org: actor.organizationId, actor: actor.id};
  if (step === 'revert') {
    return homeworkRpc('test_homework_legacy_revert', {...scope, task_id: taskId, conversion_id: homeworkText(input.conversionId)});
  }
  const draft = {taskId, testSelections: testSelections(input.testSelections), evidenceRef: homeworkText(input.evidenceRef, 500)};
  if (step === 'preview') {
    const plan = homeworkObject(await homeworkRpc('test_homework_legacy_preview', {...scope, input: draft}));
    if (typeof plan.fingerprint !== 'string') return plan;
    const expiresAt = Date.now() + 15 * 60_000;
    return {...plan, expiresAt, token: previewSignature(actor, plan.fingerprint, expiresAt).toString('hex')};
  }
  const fingerprint = homeworkText(input.fingerprint, 64);
  const token = homeworkText(input.token, 64);
  const expiresAt = input.expiresAt;
  if (typeof expiresAt !== 'number' || !Number.isSafeInteger(expiresAt) || expiresAt < Date.now()
    || !/^[a-f0-9]{64}$/.test(token)
    || !timingSafeEqual(Buffer.from(token, 'hex'), previewSignature(actor, fingerprint, expiresAt))) {
    throw new TestHomeworkError('Önizleme süresi doldu veya doğrulanamadı.', 409);
  }
  return homeworkRpc('test_homework_legacy_apply', {
    ...scope, key: homeworkText(input.requestKey), input: {...draft, fingerprint},
  });
}
