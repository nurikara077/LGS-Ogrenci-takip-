import {readFileSync} from 'node:fs';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({actor: vi.fn(), admin: vi.fn(), client: vi.fn()}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseActor: mocks.actor, requireSupabaseAdminActor: mocks.admin}));
vi.mock('./supabase.js', () => ({getSupabaseServerClient: mocks.client}));
import {createTeacherClassRelation, deleteTeacherClassRelation, listAuthorizedTeacherClassRelations} from './teacherClassRelations.js';

type Row = Record<string, unknown>;
type Result = {data: unknown; error: null | {code: string}};
const schema = JSON.parse(readFileSync(new URL('./fixtures/teacherClassProductionSchema.json', import.meta.url), 'utf8'));
const actor = {id: 'admin-1', organizationId: 'org-1', role: 'ADMIN', isActive: true};
const input = {teacherId: 'teacher-1', classId: 'class-1', subjectId: 'subject-1'};
let tables: Record<string, Row[]>;
let operations: {table: string; operation: string; payload?: Row; filters: [string, unknown][]; select?: string}[];
let readBackOverride: Row | null | undefined;
let readBackError: boolean;
let insertError: string | undefined;
let hasInserted: boolean;
// Simulates UNIQUE (organization_id, teacher_id, class_id, subject_id) WHERE is_active IS TRUE.
let activeUniqueIndex: boolean;

function relation(overrides: Row = {}): Row {
  return {id: 'existing-1', organization_id: 'org-1', teacher_id: 'teacher-1', class_id: 'class-1', subject_id: 'subject-1', is_active: true,
    created_at: '2026-10-02T10:00:00Z', updated_at: '2026-10-02T10:00:00Z', ...overrides};
}

// In-memory fixture applies the captured live NOT NULL/default/PK/FK metadata.
// It never creates a Supabase client or performs network requests.
function hasDuplicateActiveRelation(): boolean {
  const keys = tables.teacher_class_relations.filter(row => row.is_active === true)
    .map(row => [row.organization_id, row.teacher_id, row.class_id, row.subject_id].join('|'));
  return new Set(keys).size !== keys.length;
}

function query(table: string) {
  const filters: [string, unknown][] = [];
  let operation = 'read';
  let payload: Row | undefined;
  let select = '*';
  const matches = (row: Row) => filters.every(([key, value]) => Array.isArray(value) ? value.includes(row[key]) : row[key] === value);
  async function execute(single: boolean): Promise<Result> {
    operations.push({table, operation, payload, filters: [...filters], select});
    if (operation === 'insert') {
      if (insertError) return {data: null, error: {code: insertError}};
      const metadata = schema.definitions[table];
      const row = {...payload};
      for (const [column, property] of Object.entries(metadata.properties) as [string, {default?: unknown; description?: string}][]) {
        if (row[column] === undefined && Object.hasOwn(property, 'default')) row[column] = property.default === 'now()' ? '2026-10-02T10:00:00Z' : property.default;
      }
      if (metadata.required.some((column: string) => row[column] == null)) return {data: null, error: {code: '23502'}};
      for (const [column, property] of Object.entries(metadata.properties) as [string, {description?: string}][]) {
        const fk = property.description?.match(/<fk table='([^']+)' column='([^']+)'\/>/);
        if (fk && row[column] != null && !tables[fk[1]].some(target => target[fk[2]] === row[column])) return {data: null, error: {code: '23503'}};
      }
      if (tables[table].some(existing => existing.id === row.id)) return {data: null, error: {code: '23505'}};
      tables[table].push(row);
      if (activeUniqueIndex && table === 'teacher_class_relations' && hasDuplicateActiveRelation()) {
        tables[table].pop();
        return {data: null, error: {code: '23505'}};
      }
      hasInserted = true;
      return {data: single ? row : [row], error: null};
    }
    let rows = tables[table].filter(matches);
    if (operation === 'update') {
      const before = rows.map(row => ({...row}));
      rows.forEach(row => Object.assign(row, payload));
      if (activeUniqueIndex && table === 'teacher_class_relations' && hasDuplicateActiveRelation()) {
        rows.forEach((row, index) => Object.assign(row, before[index]));
        return {data: null, error: {code: '23505'}};
      }
    }
    if (operation === 'delete') tables[table] = tables[table].filter(row => !matches(row));
    if (table === 'teacher_class_relations' && operation === 'read' && hasInserted && single) {
      if (readBackError) return {data: null, error: {code: 'READ_FAILED'}};
      if (readBackOverride === null) rows = [];
      else if (readBackOverride) rows = rows.map(row => ({...row, ...readBackOverride}));
    }
    const projected = rows.map(row => select === '*' ? row : Object.fromEntries(select.split(',').map(column => [column, row[column]])));
    return {data: single ? projected[0] ?? null : projected, error: null};
  }
  const builder = {
    select(columns: string) {select = columns; return builder;},
    eq(column: string, value: unknown) {filters.push([column, value]); return builder;},
    in(column: string, values: unknown[]) {filters.push([column, values]); return builder;},
    insert(row: Row) {operation = 'insert'; payload = row; return builder;},
    update(row: Row) {operation = 'update'; payload = row; return builder;},
    delete() {operation = 'delete'; return builder;},
    single: () => execute(true), maybeSingle: () => execute(true),
    then: (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) => execute(false).then(resolve, reject),
  };
  return builder;
}

beforeEach(() => {
  operations = []; readBackOverride = undefined; readBackError = false; insertError = undefined; hasInserted = false; activeUniqueIndex = false;
  tables = {
    organizations: [{id: 'org-1'}, {id: 'org-2'}],
    users: [{id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: true}],
    teachers: [{id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', branch_subject_id: 'subject-1', is_active: true}],
    classes: [{id: 'class-1', organization_id: 'org-1', is_active: true}, {id: 'class-2', organization_id: 'org-1', is_active: true}],
    subjects: [{id: 'subject-1', organization_id: 'org-1', is_active: true}], teacher_class_relations: [],
  };
  mocks.actor.mockResolvedValue(actor); mocks.admin.mockResolvedValue(actor); mocks.client.mockReturnValue({from: query});
});

describe('teacher-class production schema regression', () => {
  it('fixture rejects missing NOT NULL organization and invalid teacher/class/subject/organization FK values', async () => {
    const withoutOrganization = {...relation()}; delete withoutOrganization.organization_id;
    await expect(query('teacher_class_relations').insert(withoutOrganization).single()).resolves.toMatchObject({error: {code: '23502'}});
    for (const column of ['organization_id', 'teacher_id', 'class_id', 'subject_id']) {
      await expect(query('teacher_class_relations').insert(relation({[column]: 'missing'})).single()).resolves.toMatchObject({error: {code: '23503'}});
    }
    expect(tables.teacher_class_relations).toEqual([]);
  });

  it('inserts trusted actor organization, validates active subject, separately reads back, and persists through list', async () => {
    const created = await createTeacherClassRelation('session', {...input, organizationId: 'org-2'} as typeof input);
    const inserted = operations.find(call => call.operation === 'insert')!;
    expect(inserted.payload).toMatchObject({organization_id: actor.organizationId, teacher_id: input.teacherId, class_id: input.classId, subject_id: input.subjectId, is_active: true});
    expect(created).toMatchObject({organizationId: actor.organizationId, isActive: true});
    const subjectRead = operations.find(call => call.table === 'subjects');
    expect(subjectRead?.filters).toEqual(expect.arrayContaining([['id', input.subjectId], ['organization_id', actor.organizationId], ['is_active', true]]));
    const readBack = operations.find(call => call.table === 'teacher_class_relations'
      && call.operation === 'read'
      && call.filters.some(([column, value]) => column === 'id' && value === created.id))!;
    expect(readBack.filters).toContainEqual(['id', created.id]);
    expect(readBack.filters).toContainEqual(['organization_id', actor.organizationId]);
    for (const field of ['id', 'organization_id', 'teacher_id', 'class_id', 'subject_id', 'is_active']) expect(readBack.select?.split(',')).toContain(field);
    await expect(listAuthorizedTeacherClassRelations('session')).resolves.toEqual([created]);
    expect(tables.teacher_class_relations).toHaveLength(1);
  });

  it.each([
    ['foreign tenant', {organization_id: 'org-2'}], ['inactive subject', {is_active: false}], ['wrong PK', {id: 'other-subject'}],
  ])('rejects %s subject before INSERT', async (_label, overrides) => {
    Object.assign(tables.subjects[0], overrides);
    await expect(createTeacherClassRelation('session', input)).rejects.toThrow(/Subject|subject/);
    expect(operations.some(call => call.operation === 'insert')).toBe(false);
  });

  it.each(['id', 'organization_id', 'teacher_id', 'class_id', 'subject_id'])('rejects read-back %s mismatch', async field => {
    readBackOverride = {[field]: 'wrong'};
    await expect(createTeacherClassRelation('session', input)).rejects.toThrow(/read-back/);
  });
  it.each([false, undefined])('rejects read-back is_active=%s', async isActive => {
    readBackOverride = {is_active: isActive};
    await expect(createTeacherClassRelation('session', input)).rejects.toThrow(/read-back/);
  });
  it('rejects missing read-back relation', async () => {
    readBackOverride = null;
    await expect(createTeacherClassRelation('session', input)).rejects.toThrow(/read-back/);
  });
  it('rejects read-back query failure', async () => {
    readBackError = true;
    await expect(createTeacherClassRelation('session', input)).rejects.toThrow(/read-back/);
  });
  it('does not read back or report success after an INSERT constraint error', async () => {
    insertError = '23503';
    await expect(createTeacherClassRelation('session', input)).rejects.toThrow('Teacher class relation create failed.');
    const insertedId = operations.find(call => call.operation === 'insert')?.payload?.id;
    expect(operations.some(call => call.table === 'teacher_class_relations'
      && call.operation === 'read'
      && call.filters.some(([column, value]) => column === 'id' && value === insertedId))).toBe(false);
  });

  describe('concurrent creates and the active-assignment unique index', () => {
    const activeRows = () => tables.teacher_class_relations.filter(row => row.is_active === true);
    const settle = () => Promise.allSettled([createTeacherClassRelation('s1', input), createTeacherClassRelation('s2', input)]);

    it('with the partial unique index, concurrent creates converge on one active row and both callers get that same relation', async () => {
      activeUniqueIndex = true;
      const results = await settle();
      const fulfilled = results.filter((result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof createTeacherClassRelation>>> => result.status === 'fulfilled');
      expect(fulfilled).toHaveLength(2);
      expect(fulfilled[0].value.id).toBe(fulfilled[1].value.id);
      expect(activeRows()).toHaveLength(1);
      expect(activeRows()[0].id).toBe(fulfilled[0].value.id);
      expect(tables.teacher_class_relations).toHaveLength(1);
    });

    it('concurrent creates over one inactive history row reactivate it once without inserting a duplicate', async () => {
      activeUniqueIndex = true;
      tables.teacher_class_relations = [relation({is_active: false})];
      const results = await settle();
      expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
      expect(operations.some(call => call.operation === 'insert')).toBe(false);
      expect(activeRows().map(row => row.id)).toEqual(['existing-1']);
    });

    it('a unique-conflict on reactivation of a second inactive row is reported as a duplicate, never as success', async () => {
      activeUniqueIndex = true;
      tables.teacher_class_relations = [
        relation({id: 'history-old', is_active: false, created_at: '2026-10-01T10:00:00Z'}),
        relation({id: 'history-new', is_active: false, created_at: '2026-10-02T10:00:00Z'}),
      ];
      await expect(createTeacherClassRelation('s1', input)).resolves.toMatchObject({id: 'history-old', isActive: true});
      tables.teacher_class_relations.find(row => row.id === 'history-old')!.is_active = false;
      tables.teacher_class_relations.find(row => row.id === 'history-new')!.is_active = true;
      await expect(createTeacherClassRelation('s2', input)).rejects.toThrow(/^Teacher is already assigned/);
      expect(activeRows().map(row => row.id)).toEqual(['history-new']);
    });

    it('keeps inactive history rows and other teachers, classes and organizations unaffected by the index', async () => {
      activeUniqueIndex = true;
      tables.teacher_class_relations = [
        relation({id: 'history', is_active: false}),
        relation({id: 'other-class', class_id: 'class-2'}),
        relation({id: 'other-org', organization_id: 'org-2'}),
      ];
      await expect(createTeacherClassRelation('s1', {...input, classId: 'class-2'})).rejects.toThrow(/^Teacher is already assigned/);
      await expect(createTeacherClassRelation('s2', input)).resolves.toMatchObject({id: 'history', isActive: true});
      expect(tables.teacher_class_relations.map(row => row.id).sort()).toEqual(['history', 'other-class', 'other-org']);
    });
  });
  it('ADMIN mapping uses actual DB inactive flag and excludes foreign-organization relations', async () => {
    tables.teacher_class_relations = [relation({is_active: false}), relation({id: 'foreign', organization_id: 'org-2'})];
    await expect(listAuthorizedTeacherClassRelations('session')).resolves.toMatchObject([{id: 'existing-1', organizationId: 'org-1', isActive: false}]);
  });
  it('TEACHER reads exclude inactive and foreign-organization relations', async () => {
    mocks.actor.mockResolvedValue({...actor, id: 'user-1', role: 'TEACHER'});
    tables.teacher_class_relations = [relation(), relation({id: 'inactive', is_active: false}), relation({id: 'foreign', organization_id: 'org-2'})];
    await expect(listAuthorizedTeacherClassRelations('session')).resolves.toMatchObject([{id: 'existing-1', isActive: true}]);
  });

  it('physically deletes only the exact tenant/teacher/class/subject relation and preserves every other relation', async () => {
    tables.teacher_class_relations = [relation(), relation({id: 'other-class', class_id: 'class-2'}), relation({id: 'other-teacher', teacher_id: 'teacher-2'}), relation({id: 'other-subject', subject_id: 'subject-2'})];
    const others = tables.teacher_class_relations.slice(1);
    await expect(deleteTeacherClassRelation('session', 'existing-1')).resolves.toMatchObject({id: 'existing-1', organizationId: 'org-1'});
    expect(tables.teacher_class_relations).toEqual(others);
    const deletion = operations.find(call => call.operation === 'delete')!;
    expect(deletion.filters).toEqual(expect.arrayContaining([['id', 'existing-1'], ['organization_id', 'org-1'], ['teacher_id', 'teacher-1'], ['class_id', 'class-1'], ['subject_id', 'subject-1']]));
  });
  it.each([
    ['relation tenant', 'teacher_class_relations', {organization_id: 'org-2'}],
    ['teacher tenant', 'teachers', {organization_id: 'org-2'}],
    ['class tenant', 'classes', {organization_id: 'org-2'}],
    ['subject tenant', 'subjects', {organization_id: 'org-2'}],
    ['missing subject', 'teacher_class_relations', {subject_id: 'missing'}],
  ])('does not delete on %s mismatch', async (_label, table, overrides) => {
    tables.teacher_class_relations = [relation()];
    Object.assign(tables[table][0], overrides);
    await expect(deleteTeacherClassRelation('session', 'existing-1')).rejects.toThrow();
    expect(operations.some(call => call.operation === 'delete')).toBe(false);
    expect(tables.teacher_class_relations).toHaveLength(1);
  });
});
