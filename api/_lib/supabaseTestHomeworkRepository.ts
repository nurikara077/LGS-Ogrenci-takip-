import {assessmentRpc} from './assessmentRpc.js';
import {isEducationLevelSelectionEnabled} from './educationLevelAccess.js';
import type {DailyTask, TaskTest} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import type {SupabaseActor} from './supabaseActor.js';
import {createSupabaseNotification} from './supabaseNotificationsRepository.js';
import {limitCatalogue} from '../../src/utils/limitCataloguePreview.js';

export class TestHomeworkError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export function homeworkObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TestHomeworkError('Geçersiz istek.');
  return value as Record<string, unknown>;
}

export function homeworkText(value: unknown, maxLength = 128): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) throw new TestHomeworkError('Zorunlu alan eksik veya geçersiz.');
  return value.trim();
}

export function homeworkInt(value: unknown, minimum: number, maximum: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new TestHomeworkError('Girilen sayı izin verilen aralıkta değil.');
  }
  return value;
}

export async function homeworkRpc(name: string, parameters: Record<string, unknown>): Promise<unknown> {
  if (isEducationLevelSelectionEnabled()) name = name.replace(/^limit_8a_homework_/, 'test_homework_');
  const {data, error} = await assessmentRpc(name, name, parameters);
  if (!error) return data;
  if (['42501', 'PT403'].includes(error.code)) throw new TestHomeworkError('Bu ödev işlemi için yetkiniz bulunmuyor.', 403);
  if (error.code === 'PT404') throw new TestHomeworkError('Ödev veya kaynak bulunamadı.', 404);
  if (error.code === 'PT409' && error.message === 'TEST_HOMEWORK_TOPIC_CLOSED') {
    throw new TestHomeworkError('Seçilen konu sınıftaki tüm öğrencilere zaten atandı.', 409);
  }
  if (['PT409', '23505', '40001', '40P01'].includes(error.code)) {
    throw new TestHomeworkError('Kayıt, katalog veya teslim durumu değişti. Listeyi yenileyip tekrar deneyin.', 409);
  }
  if (error.code?.startsWith('22') || error.code === '23514') throw new TestHomeworkError('Test ödevi bilgileri veya soru toplamı geçersiz.');
  throw new TestHomeworkError('Test ödevi işlemi tamamlanamadı.', 502);
}

export async function loadTestHomeworkDetails(organizationId: string, ids: string[]): Promise<TaskTest[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
  const rows: TaskTest[] = [];
  for (const chunk of chunks) {
    const result = await homeworkRpc('limit_8a_homework_details', {org: organizationId, ids: chunk});
    if (!Array.isArray(result)) throw new TestHomeworkError('Test ödevi ayrıntıları okunamadı.', 502);
    rows.push(...result as TaskTest[]);
  }
  return rows;
}

export async function attachTestHomeworkDetails(organizationId: string, tasks: DailyTask[]): Promise<DailyTask[]> {
  if (!isEducationLevelSelectionEnabled() && organizationId !== limitCatalogue.organizationId) return tasks;
  const limitTasks = isEducationLevelSelectionEnabled() ? tasks : tasks.filter((task) => task.taskType === 'TEST_TARGET' && task.resourceId === limitCatalogue.resourceId);
  if (!limitTasks.length) return tasks;
  const details = await loadTestHomeworkDetails(organizationId, limitTasks.map(({id}) => id));
  const grouped = new Map<string, TaskTest[]>();
  for (const detail of details) {
    const group = grouped.get(detail.taskId);
    if (group) group.push(detail);
    else grouped.set(detail.taskId, [detail]);
  }
  return tasks.map((task) => {
    const tests = grouped.get(task.id);
    return tests ? {...task, tests, testConversionId: tests.find((test) => test.conversionId)?.conversionId ?? undefined} : task;
  });
}

function limitedArray(value: unknown): unknown[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) throw new TestHomeworkError('Bir ile yüz kayıt seçin.');
  return value;
}

export function testSelections(value: unknown) {
  const selections = limitedArray(value).map((raw) => {
    const item = homeworkObject(raw);
    return {resourceTestId: homeworkText(item.resourceTestId), expectedRevision: homeworkInt(item.expectedRevision, 1, 2_147_483_647)};
  });
  if (new Set(selections.map((item) => item.resourceTestId)).size !== selections.length) {
    throw new TestHomeworkError('Aynı test birden fazla kez seçilemez.');
  }
  return selections;
}

function calendarDate(value: unknown): string {
  const date = homeworkText(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
    || new Date(date).toISOString().slice(0, 10) !== date) throw new TestHomeworkError('Geçerli tarih seçin.');
  return date;
}

function requestKey(value: unknown) {
  const key = homeworkText(value);
  if (key.length < 16) throw new TestHomeworkError('İstek anahtarı geçersiz.');
  return key;
}

export async function writeTestHomework(actor: SupabaseActor, action: 'create' | 'submit', input: Record<string, unknown>) {
  const key = requestKey(input.requestKey);
  if (action === 'create') {
    if (actor.role === 'STUDENT') throw new TestHomeworkError('Yalnız öğretmen veya yönetici ödev verebilir.', 403);
    return homeworkRpc('limit_8a_homework_create', {
      org: actor.organizationId, actor: actor.id, key,
      input: {
        resourceId: homeworkText(input.resourceId), teacherId: homeworkText(input.teacherId),
        studentIds: limitedArray(input.studentIds).map((id) => homeworkText(id)),
        classId: input.classId ? homeworkText(input.classId) : undefined,
        assignmentKind: input.assignmentKind === 'MAKEUP' ? 'MAKEUP' : 'INDIVIDUAL',
        taskDate: calendarDate(input.taskDate), dueDate: calendarDate(input.dueDate),
        description: typeof input.description === 'string' ? input.description.trim().slice(0, 2000) : undefined,
        testSelections: testSelections(input.testSelections),
      },
    });
  }
  if (actor.role !== 'STUDENT') throw new TestHomeworkError('Teslimi ilgili öğrenci yapabilir.', 403);
  if (input.completeAll === true) {
    return homeworkRpc('limit_8a_homework_submit', {
      org: actor.organizationId, actor: actor.id, key,
      input: {taskId: homeworkText(input.taskId), completeAll: true},
    });
  }
  const entries = limitedArray(input.entries).map((raw) => {
    const item = homeworkObject(raw);
    return {
      taskTestId: homeworkText(item.taskTestId),
      expectedRevision: homeworkInt(item.expectedRevision, 0, 2_147_483_647),
      withdraw: item.withdraw === true,
      correct: item.correct == null ? undefined : homeworkInt(item.correct, 0, 10000),
      incorrect: item.incorrect == null ? undefined : homeworkInt(item.incorrect, 0, 10000),
      blank: item.blank == null ? undefined : homeworkInt(item.blank, 0, 10000),
      minutes: item.minutes == null ? undefined : homeworkInt(item.minutes, 0, 1440),
      notes: typeof item.notes === 'string' ? item.notes.slice(0, 2000) : undefined,
    };
  });
  const result = homeworkObject(await homeworkRpc('limit_8a_homework_submit', {
    org: actor.organizationId, actor: actor.id, key, input: {taskId: homeworkText(input.taskId), entries},
  }));
  if (result.newlyCompleted === true) {
    try {
      const teacherId = homeworkObject(result.task).teacher_id;
      if (typeof teacherId === 'string') {
        const {data, error} = await getSupabaseServerClient().from('teachers').select('user_id')
          .eq('organization_id', actor.organizationId).eq('id', teacherId).eq('is_active', true).maybeSingle();
        if (!error && typeof data?.user_id === 'string') {
          await createSupabaseNotification(actor.id, {userId: data.user_id, title: 'Test ödevi onayınızı bekliyor',
            message: 'Öğrenci atanan testlerin tamamını teslim etti.', type: 'STUDY_RECORD_ENTERED'});
        }
      }
    } catch {
      console.warn('Test homework notification failed after submission.');
    }
  }
  return result;
}

export async function editTestHomework(actor: SupabaseActor, input: Record<string, unknown>) {
  if (actor.role === 'STUDENT') throw new TestHomeworkError('Bu ödev işlemi için yetkiniz bulunmuyor.', 403);
  return homeworkRpc('test_homework_manage', {org: actor.organizationId, actor: actor.id, input: {
    taskId: input.taskId ? homeworkText(input.taskId) : undefined,
    assignmentId: input.assignmentId ? homeworkText(input.assignmentId) : undefined,
    resourceId: homeworkText(input.resourceId),
    taskDate: calendarDate(input.taskDate), dueDate: calendarDate(input.dueDate),
    description: typeof input.description === 'string' ? input.description.trim().slice(0, 2000) : undefined,
    testSelections: Array.isArray(input.testSelections) && input.testSelections.length === 0 ? [] : testSelections(input.testSelections),
  }});
}

export async function submitLegacyHomework(actor: SupabaseActor, input: Record<string, unknown>) {
  if (actor.role !== 'STUDENT') throw new TestHomeworkError('Teslimi ilgili öğrenci yapabilir.', 403);
  return homeworkObject(await homeworkRpc('test_homework_legacy_submit', {
    org: actor.organizationId, actor: actor.id, key: requestKey(input.requestKey),
    input: {
      dailyTaskId: homeworkText(input.dailyTaskId), completeTask: input.completeTask === true,
      actualQuestionCount: homeworkInt(input.actualQuestionCount, 0, 100000),
      actualDurationMinutes: homeworkInt(input.actualDurationMinutes, 0, 1440),
      completedStartPage: input.completedStartPage == null ? undefined : homeworkInt(input.completedStartPage, 1, 100000),
      completedEndPage: input.completedEndPage == null ? undefined : homeworkInt(input.completedEndPage, 1, 100000),
      studentNotes: typeof input.studentNotes === 'string' ? input.studentNotes.slice(0, 2000) : undefined,
    },
  }));
}
