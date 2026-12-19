import {limitCatalogue, type LimitCatalogueTest} from '../../src/utils/limitCataloguePreview.js';
import {listAuthorizedTeacherClassRelations} from './teacherClassRelations.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor} from './supabaseActor.js';

export async function readLimitCataloguePreview(actorId: string): Promise<LimitCatalogueTest[] | null> {
  if (process.env.LIMIT_CATALOG_PREVIEW_ENABLED !== 'true') return null;
  const {organizationId, classId, resourceId, subjectId} = limitCatalogue;
  const actor = await requireSupabaseActor(actorId);
  if (actor.role !== 'TEACHER' || actor.organizationId !== organizationId) return null;

  const relations = await listAuthorizedTeacherClassRelations(actorId);
  if (!relations?.some(relation =>
    relation.isActive && relation.classId === classId && relation.subjectId === subjectId)) return null;

  const db = getSupabaseServerClient();
  const [schoolClass, assignment, book, access] = await Promise.all([
    db.from('classes').select('id').eq('organization_id', organizationId).eq('id', classId)
      .eq('grade_level', 8).eq('is_active', true).maybeSingle(),
    db.from('class_resource_assignments').select('id').eq('organization_id', organizationId)
      .eq('class_id', classId).eq('resource_id', resourceId).eq('is_active', true).maybeSingle(),
    db.from('resources').select('id').eq('organization_id', organizationId).eq('id', resourceId)
      .eq('subject_id', subjectId).eq('is_archived', false).eq('is_deleted', false).maybeSingle(),
    db.rpc('test_homework_catalog_visible', {org:organizationId, actor:actor.id, book:resourceId}),
  ]);
  if (schoolClass.error || assignment.error || book.error || access.error) throw new Error('Limit catalogue authorization failed.');
  if (!schoolClass.data || !assignment.data || !book.data || access.data !== true) return null;

  const [topics, tests] = await Promise.all([
    db.from('resource_topics').select('id,name').eq('organization_id', organizationId)
      .eq('resource_id', resourceId).order('sort_order').order('id'),
    db.from('resource_tests').select('id,resource_topic_id,test_number,question_count,start_page,end_page')
      .eq('organization_id', organizationId).eq('resource_id', resourceId).eq('state', 'PUBLISHED')
      .order('test_number').order('id').limit(1000),
  ]);
  if (topics.error || tests.error) throw new Error('Limit catalogue could not be read.');
  const order = new Map(topics.data.map((topic, index) => [topic.id, {name:topic.name, index}]));
  if (tests.data.some(test => !order.has(test.resource_topic_id))) throw new Error('Limit catalogue topic is unavailable.');

  return [...tests.data]
    .sort((left, right) => order.get(left.resource_topic_id)!.index - order.get(right.resource_topic_id)!.index
      || left.test_number - right.test_number)
    .map(test => ({
      id:test.id,
      topic:order.get(test.resource_topic_id)!.name,
      number:test.test_number,
      questions:test.question_count,
      firstPage:test.start_page,
      lastPage:test.end_page,
    }));
}
