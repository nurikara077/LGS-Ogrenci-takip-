import type {ResourceTest} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import type {SupabaseActor} from './supabaseActor.js';
import {homeworkInt, homeworkRpc, homeworkText, TestHomeworkError} from './supabaseTestHomeworkRepository.js';

export async function listResourceTests(actor: SupabaseActor, resourceId: string): Promise<ResourceTest[]> {
  if (actor.role === 'STUDENT') throw new TestHomeworkError('Test kataloğuna erişim yetkiniz yok.', 403);
  const db = getSupabaseServerClient();
  const {data: resource, error: resourceError} = await db.from('resources').select('id,subject_id')
    .eq('organization_id', actor.organizationId).eq('id', resourceId)
    .eq('is_deleted', false).eq('is_archived', false).maybeSingle();
  if (resourceError) throw new TestHomeworkError('Kaynak okunamadı.', 502);
  if (!resource) throw new TestHomeworkError('Kaynak bulunamadı.', 404);
  if (actor.role === 'TEACHER') {
    const allowed = await homeworkRpc('test_homework_catalog_visible', {
      org: actor.organizationId, actor: actor.id, book: resourceId,
    });
    if (allowed !== true) throw new TestHomeworkError('Kaynak bulunamadı.', 404);
  }
  const [topics, units] = await Promise.all([
    db.from('resource_topics').select('id,name,start_page,end_page,sort_order,resource_unit_id')
      .eq('organization_id', actor.organizationId).eq('resource_id', resourceId),
    db.from('resource_units').select('id,name').eq('organization_id', actor.organizationId)
      .eq('resource_id', resourceId),
  ]);
  if (topics.error || units.error) throw new TestHomeworkError('Test konuları okunamadı.', 502);
  const names = new Map((topics.data ?? []).map((row) => [row.id, row]));
  const unitNames = new Map((units.data ?? []).map((row) => [row.id, row.name]));
  const results: ResourceTest[] = [];
  for (let offset = 0; ; offset += 200) {
    let query = db.from('resource_tests')
      .select('id,resource_topic_id,test_number,question_count,start_page,end_page,revision,state')
      .eq('organization_id', actor.organizationId).eq('resource_id', resourceId);
    if (actor.role === 'TEACHER') query = query.eq('state', 'PUBLISHED');
    const {data, error} = await query.order('resource_topic_id').order('test_number').order('id').range(offset, offset + 199);
    if (error) throw new TestHomeworkError('Test kataloğu okunamadı.', 502);
    for (const row of data) {
      const topic = names.get(row.resource_topic_id);
      if (!topic) continue;
      results.push({
        id: row.id, resourceTopicId: row.resource_topic_id, topicName: topic.name,
        topicStartPage: topic.start_page, topicEndPage: topic.end_page,
        unitName: unitNames.get(topic.resource_unit_id), testNumber: row.test_number, questionCount: row.question_count,
        startPage: row.start_page, endPage: row.end_page, revision: row.revision, state: row.state,
      });
    }
    if (data.length < 200) {
      return results.sort((left, right) => (names.get(left.resourceTopicId)?.sort_order ?? 0)
        - (names.get(right.resourceTopicId)?.sort_order ?? 0)
        || left.resourceTopicId.localeCompare(right.resourceTopicId) || left.testNumber - right.testNumber);
    }
  }
}

export async function saveResourceTest(actor: SupabaseActor, input: Record<string, unknown>) {
  if (actor.role !== 'ADMIN') throw new TestHomeworkError('Test kataloğunu kurum yöneticisi düzenler.', 403);
  const state = input.state;
  if (state !== 'DRAFT' && state !== 'PUBLISHED' && state !== 'ARCHIVED') throw new TestHomeworkError('Geçersiz katalog durumu.');
  const evidenceRef = input.evidenceRef ? homeworkText(input.evidenceRef, 500) : undefined;
  if (state === 'PUBLISHED' && !evidenceRef) throw new TestHomeworkError('Yayımlama için doğrulanmış kaynak referansı girin.');
  const id = await homeworkRpc('test_homework_catalog_save', {
    org: actor.organizationId, actor: actor.id,
    input: {
      id: input.id ? homeworkText(input.id) : undefined,
      expectedRevision: input.id ? homeworkInt(input.expectedRevision, 1, 2_147_483_647) : undefined,
      resourceId: homeworkText(input.resourceId), topicId: homeworkText(input.topicId),
      unitName: input.unitName ? homeworkText(input.unitName, 120) : undefined,
      testNumber: homeworkInt(input.testNumber, 1, 100_000), questionCount: homeworkInt(input.questionCount, 1, 10_000),
      startPage: input.startPage == null ? undefined : homeworkInt(input.startPage, 1, 100_000),
      endPage: input.endPage == null ? undefined : homeworkInt(input.endPage, 1, 100_000),
      evidenceRef, state,
    },
  });
  return {id};
}
