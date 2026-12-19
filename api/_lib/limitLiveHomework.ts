import type {VercelResponse} from '../data.js';
import {limitCatalogue} from '../../src/utils/limitCataloguePreview.js';
import {listAuthorizedTeacherClassRelations} from './teacherClassRelations.js';
import {requireSupabaseActor, SupabaseActorAuthenticationError, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';
import {testHomeworkEnabled} from './testHomeworkFeature.js';
import {listResourceTests} from './supabaseResourceTestsRepository.js';
import {editTestHomework, homeworkObject, homeworkRpc, homeworkText, TestHomeworkError, writeTestHomework} from './supabaseTestHomeworkRepository.js';

async function canManageLimit(actor: SupabaseActor) {
  if (actor.organizationId !== limitCatalogue.organizationId || actor.role !== 'TEACHER') return false;
  const relations = await listAuthorizedTeacherClassRelations(actor.id);
  return Boolean(relations?.some(relation => relation.isActive
    && relation.classId === limitCatalogue.classId && relation.subjectId === limitCatalogue.subjectId));
}

async function requireLimitTask(input: Record<string, unknown>, actor: SupabaseActor) {
  const db = getSupabaseServerClient();
  let task = db.from('tasks').select('class_assignment_batch_id')
    .eq('organization_id', actor.organizationId).eq('resource_id', limitCatalogue.resourceId)
    .eq('task_type', 'TEST_TARGET').eq('is_deleted', false);
  if (input.taskId) task = task.eq('id', homeworkText(input.taskId));
  else task = task.eq('class_assignment_batch_id', homeworkText(input.assignmentId));
  const {data, error} = await task.limit(1).maybeSingle();
  if (error) throw new TestHomeworkError('Test ödevi denetlenemedi.', 502);
  if (!data?.class_assignment_batch_id) throw new TestHomeworkError('8-A test ödevi bulunamadı.', 404);
  const batch = await db.from('class_task_assignment_batches').select('id').eq('organization_id', actor.organizationId)
    .eq('class_id', limitCatalogue.classId).eq('id', data.class_assignment_batch_id).maybeSingle();
  if (batch.error) throw new TestHomeworkError('Sınıf ataması denetlenemedi.', 502);
  if (!batch.data) throw new TestHomeworkError('8-A test ödevi bulunamadı.', 404);
}

export async function handleTestHomework(res: VercelResponse, actorId: string, action: string, data: unknown) {
  try {
    const actor = await requireSupabaseActor(actorId);
    const enabled = testHomeworkEnabled() && actor.organizationId === limitCatalogue.organizationId;
    if (action === 'test-homework-status') {
      return res.status(200).json({success: true, data: {enabled: enabled && await canManageLimit(actor), legacySubmit: false}});
    }
    if (!enabled) return res.status(404).json({success:false, error:'Test ödevleri bu ortamda kapalı.'});
    const input = homeworkObject(data);

    if (action === 'test-homework-submit') {
      if (actor.role !== 'STUDENT') throw new TestHomeworkError('Bu işlemi öğrenci yapabilir.', 403);
      await requireLimitTask({taskId:homeworkText(input.taskId)}, actor);
      return res.status(200).json({success:true, data:await writeTestHomework(actor, 'submit', input)});
    }
    if (!await canManageLimit(actor)) throw new TestHomeworkError('8-A Fen Bilimleri yetkisi gerekiyor.', 403);
    if (input.resourceId !== limitCatalogue.resourceId) throw new TestHomeworkError('8-A Limit kaynağı gerekli.', 404);
    switch (action) {
      case 'test-homework-catalog':
        return res.status(200).json({success:true, data:await listResourceTests(actor, limitCatalogue.resourceId)});
      case 'test-homework-closed-topics':
        if (input.classId !== limitCatalogue.classId) throw new TestHomeworkError('8-A sınıfı gerekli.', 404);
        return res.status(200).json({success:true, data:await homeworkRpc('limit_8a_homework_closed_topics', {
          org:actor.organizationId, target_class:limitCatalogue.classId, book:limitCatalogue.resourceId,
        })});
      case 'test-homework-create':
        if (input.classId !== limitCatalogue.classId) throw new TestHomeworkError('8-A sınıfı gerekli.', 404);
        return res.status(200).json({success:true, data:await writeTestHomework(actor, 'create', input)});
      case 'test-homework-edit':
        await requireLimitTask(input, actor);
        return res.status(200).json({success:true, data:await editTestHomework(actor, input)});
      default:
        return res.status(404).json({success:false, error:'Test ödevi işlemi bulunamadı.'});
    }
  } catch (error) {
    const status = error instanceof TestHomeworkError ? error.status
      : error instanceof SupabaseActorAuthenticationError ? 403 : 502;
    return res.status(status).json({success:false, error:error instanceof TestHomeworkError
      ? error.message : 'Test ödevi işlemi tamamlanamadı.'});
  }
}
