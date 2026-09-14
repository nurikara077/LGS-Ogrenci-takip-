import {
  Class,
  Organization,
  Resource,
  ResourceTopic,
  StudentResource,
  StudentProfile,
  Subject,
  TeacherProfile,
  TeacherClassRelation,
  User,
} from '../../types';
import {
  IClassRepository,
  IDataStore,
  IOrganizationRepository,
  IResourceRepository,
  IResourceTopicRepository,
  IStudentResourceRepository,
  IStudentProfileRepository,
  ISubjectRepository,
  ITeacherProfileRepository,
  ITeacherClassRelationRepository,
  IUserRepository,
  IRepository,
} from '../interfaces/IRepository';
import { LocalStorageDataStore } from '../local/LocalStorageDataStore';
import { PROTECTED_ADMIN_USER_IDS } from '../../data/productionSeed';

export const GOOGLE_SHEETS_ENTITIES = [
  'Kurumlar', 'Kullanicilar', 'Ogrenciler', 'Ogretmenler', 'Siniflar', 'Dersler',
  'OgretmenOgrenciIliskileri', 'OgretmenSinifIliskileri', 'Kaynaklar', 'KaynakKonulari',
  'OgretmenKaynakAtamalari', 'OgrenciKaynakAtamalari', 'TamamlananSayfalar',
  'HaftalikPlanlar', 'Gorevler', 'CalismaKayitlari', 'Bildirimler', 'IslemKayitlari',
  'UygulamaAyarlari',
] as const;

const REQUEST_TIMEOUT_MS = 30_000;
export const GOOGLE_SHEETS_READ_CACHE_TTL_MS = 30_000;
type GoogleEntity = typeof GOOGLE_SHEETS_ENTITIES[number];
type RemoteItem = Record<string, unknown>;

export type GoogleInitialSnapshot = {
  organizations: Organization[];
  users: User[];
  studentProfiles: StudentProfile[];
  teacherProfiles: TeacherProfile[];
  teacherClassRelations: TeacherClassRelation[];
  classes: Class[];
  subjects: Subject[];
  resources: Resource[];
  resourceTopics: ResourceTopic[];
  studentResources?: StudentResource[];
};

type ApiRequest = {
  action: 'list' | 'get' | 'create' | 'update' | 'delete' | 'snapshot';
  entity?: GoogleEntity;
  id?: string;
  data?: RemoteItem;
};

function mapOrganization(row: RemoteItem): Organization {
  return {
    id: String(row.id ?? row.ID ?? ''),
    name: String(row.name ?? row.ad ?? row.kurumAdi ?? ''),
    code: String(row.code ?? row.kod ?? ''),
    logoUrl: row.logoUrl == null ? undefined : String(row.logoUrl),
    createdAt: String(row.createdAt ?? row.olusturulmaTarihi ?? new Date(0).toISOString()),
  };
}

function mapStudent(row: RemoteItem): StudentProfile {
  return {
    id: String(row.id ?? row.ID ?? ''),
    userId: String(row.userId ?? row.kullaniciId ?? ''),
    classId: row.classId == null && row.sinifId == null ? undefined : String(row.classId ?? row.sinifId),
    studentNumber: row.studentNumber == null && row.ogrenciNo == null ? undefined : String(row.studentNumber ?? row.ogrenciNo),
    parentPhone: row.parentPhone == null && row.veliTelefonu == null ? undefined : String(row.parentPhone ?? row.veliTelefonu),
    notes: row.notes == null && row.notlar == null ? undefined : String(row.notes ?? row.notlar),
    organizationId: row.organizationId == null && row.kurumId == null ? undefined : String(row.organizationId ?? row.kurumId),
  };
}

function mapTeacher(row: RemoteItem): TeacherProfile {
  return {
    id: String(row.id ?? row.ID ?? ''),
    userId: String(row.userId ?? row.kullaniciId ?? ''),
    branchSubjectId: String(row.branchSubjectId ?? row.bransDersId ?? ''),
    branch: row.branch == null && row.brans == null ? undefined : String(row.branch ?? row.brans),
    isIndependent: parseBoolean(row.isIndependent ?? row.bagimsizMi),
    organizationId: row.organizationId == null && row.kurumId == null ? undefined : String(row.organizationId ?? row.kurumId),
  };
}

function mapTeacherClassRelation(row: RemoteItem): TeacherClassRelation {
  return {
    id: String(row.id ?? row.ID ?? ''),
    teacherId: String(row.teacherId ?? row.ogretmenId ?? ''),
    classId: String(row.classId ?? row.sinifId ?? ''),
    subjectId: String(row.subjectId ?? row.dersId ?? ''),
    organizationId: row.organizationId == null && row.kurumId == null ? undefined : String(row.organizationId ?? row.kurumId),
    isActive: row.isActive == null ? true : parseBoolean(row.isActive),
    createdAt: row.createdAt == null ? undefined : String(row.createdAt),
    updatedAt: row.updatedAt == null ? undefined : String(row.updatedAt),
  };
}

function mapClass(row: RemoteItem): Class {
  return {
    id: String(row.id ?? row.ID ?? ''),
    organizationId: String(row.organizationId ?? row.kurumId ?? row.institution_id ?? ''),
    name: String(row.name ?? row.ad ?? row.sinifAdi ?? ''),
    gradeLevel: Number(row.gradeLevel ?? row.sinifSeviyesi ?? row.grade_level ?? 0),
    academicYear: String(row.academicYear ?? row.akademikYil ?? row.academic_year ?? ''),
  };
}

function mapSubject(row: RemoteItem): Subject {
  return {
    id: String(row.id ?? row.ID ?? ''),
    name: String(row.name ?? row.ad ?? row.dersAdi ?? ''),
    code: String(row.code ?? row.kod ?? row.dersKodu ?? ''),
    colorHex: String(row.colorHex ?? row.renkKodu ?? row.color_hex ?? '#2563EB'),
    isCustom: row.isCustom == null && row.ozelMi == null && row.is_custom == null
      ? undefined
      : parseBoolean(row.isCustom ?? row.ozelMi ?? row.is_custom),
  };
}

function mapResource(row: RemoteItem): Resource {
  return {
    id: String(row.id ?? row.ID ?? ''),
    createdByTeacherId: row.createdByTeacherId == null ? undefined : String(row.createdByTeacherId),
    createdBy: row.createdBy == null ? undefined : String(row.createdBy),
    organizationId: row.organizationId == null && row.kurumId == null
      ? undefined
      : String(row.organizationId ?? row.kurumId),
    institutionId: row.institutionId == null && row.kurumId == null
      ? undefined
      : String(row.institutionId ?? row.kurumId),
    subjectId: String(row.subjectId ?? row.dersId ?? ''),
    title: String(row.title ?? row.baslik ?? row.ad ?? ''),
    publisher: String(row.publisher ?? row.yayinci ?? ''),
    gradeLevel: Number(row.gradeLevel ?? row.sinifSeviyesi ?? 8),
    totalPages: Number(row.totalPages ?? row.toplamSayfa ?? 0),
    startPage: Number(row.startPage ?? row.baslangicSayfasi ?? 1),
    endPage: Number(row.endPage ?? row.bitisSayfasi ?? row.totalPages ?? 0),
    description: row.description == null && row.aciklama == null
      ? undefined
      : String(row.description ?? row.aciklama),
    isArchived: row.isArchived == null ? false : parseBoolean(row.isArchived),
    status: String(row.status ?? row.durum ?? 'ACTIVE') === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
    isDeleted: row.isDeleted == null ? undefined : parseBoolean(row.isDeleted),
    deletedAt: row.deletedAt == null ? undefined : String(row.deletedAt),
    createdAt: String(row.createdAt ?? row.olusturulmaTarihi ?? new Date(0).toISOString()),
    updatedAt: row.updatedAt == null ? undefined : String(row.updatedAt),
  };
}

function mapResourceTopic(row: RemoteItem): ResourceTopic {
  return {
    id: String(row.id ?? row.ID ?? ''),
    resourceId: String(row.resourceId ?? row.kaynakId ?? ''),
    title: String(row.title ?? row.baslik ?? row.ad ?? ''),
    startPage: Number(row.startPage ?? row.baslangicSayfasi ?? 1),
    endPage: Number(row.endPage ?? row.bitisSayfasi ?? 1),
    orderIndex: Number(row.orderIndex ?? row.sira ?? 0),
  };
}

function mapStudentResource(row: RemoteItem): StudentResource {
  return {
    id: String(row.id ?? row.ID ?? ''),
    studentId: String(row.studentId ?? row.ogrenciId ?? ''),
    resourceId: String(row.resourceId ?? row.kaynakId ?? ''),
    assignedByTeacherId: String(row.assignedByTeacherId ?? row.atananOgretmenId ?? row.teacherId ?? ''),
    assignedStartPage: Number(row.assignedStartPage ?? row.atananBaslangicSayfasi ?? 1),
    assignedEndPage: Number(row.assignedEndPage ?? row.atananBitisSayfasi ?? 1),
    targetDate: row.targetDate == null && row.hedefTarih == null ? undefined : String(row.targetDate ?? row.hedefTarih),
    dailyQuestionTarget: row.dailyQuestionTarget == null && row.gunlukSoruHedefi == null
      ? undefined
      : Number(row.dailyQuestionTarget ?? row.gunlukSoruHedefi),
    description: row.description == null && row.aciklama == null ? undefined : String(row.description ?? row.aciklama),
    status: String(row.status ?? row.durum ?? 'ACTIVE') as StudentResource['status'],
    assignedAt: String(row.assignedAt ?? row.atanmaTarihi ?? new Date(0).toISOString()),
  };
}

function mapUser(row: RemoteItem): User {
  return {
    id: String(row.id ?? row.ID ?? ''),
    email: String(row.email ?? row.eposta ?? ''),
    fullName: String(row.fullName ?? row.adSoyad ?? row.name ?? ''),
    role: String(row.role ?? row.rol ?? 'STUDENT') as User['role'],
    username: row.username == null ? undefined : String(row.username),
    mustChangePassword: row.mustChangePassword == null ? undefined : parseBoolean(row.mustChangePassword),
    phone: row.phone == null ? undefined : String(row.phone),
    avatarUrl: row.avatarUrl == null ? undefined : String(row.avatarUrl),
    organizationId: row.organizationId == null && row.kurumId == null ? undefined : String(row.organizationId ?? row.kurumId),
    createdAt: String(row.createdAt ?? row.olusturulmaTarihi ?? new Date(0).toISOString()),
    updatedAt: row.updatedAt == null ? undefined : String(row.updatedAt),
    isActive: row.isActive == null ? true : parseBoolean(row.isActive),
  };
}

function parseBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  return String(value).trim().toLowerCase() === 'true' || String(value).trim() === '1';
}

function toRemoteData(item: object): RemoteItem {
  return { ...item } as RemoteItem;
}

class GoogleSheetsRepository<T extends object> implements IRepository<T> {
  private cachedRows?: { expiresAt: number; rows: T[] };
  private inFlightRows?: Promise<T[]>;
  private onMutationSuccess: () => void = () => undefined;

  constructor(
    private readonly entity: GoogleEntity,
    private readonly map: (row: RemoteItem) => T,
    private readonly allowedActions: ApiRequest['action'][] = ['list', 'get', 'create', 'update', 'delete'],
  ) { }

  private ensureSupported(action: ApiRequest['action']): void {
    if (!this.allowedActions.includes(action)) {
      throw new Error(`${this.entity} için ${action} işlemi henüz desteklenmiyor.`);
    }
  }

  async getAll(filter?: (item: T) => boolean): Promise<T[]> {
    this.ensureSupported('list');
    const rows = await this.getRows();
    return filter ? rows.filter(filter) : rows;
  }

  protected async getAllFresh(filter?: (item: T) => boolean): Promise<T[]> {
    this.ensureSupported('list');
    const rows = await this.getRows(true);
    return filter ? rows.filter(filter) : rows;
  }

  private async getRows(forceRefresh = false): Promise<T[]> {
    if (!forceRefresh && this.cachedRows && this.cachedRows.expiresAt > Date.now()) {
      return [...this.cachedRows.rows];
    }
    if (this.inFlightRows) return this.inFlightRows.then((rows) => [...rows]);

    const requestPromise = request({ action: 'list', entity: this.entity })
      .then((response) => extractRows(response).map(this.map));
    this.inFlightRows = requestPromise;
    try {
      const rows = await requestPromise;
      this.cachedRows = {
        rows: [...rows],
        expiresAt: Date.now() + GOOGLE_SHEETS_READ_CACHE_TTL_MS,
      };
      return [...rows];
    } finally {
      if (this.inFlightRows === requestPromise) this.inFlightRows = undefined;
    }
  }

  private invalidateReadCache(): void {
    this.cachedRows = undefined;
  }

  setMutationSuccessHandler(handler: () => void): void {
    this.onMutationSuccess = handler;
  }

  async getById(id: string): Promise<T | null> {
    this.ensureSupported('get');
    const response = await request({ action: 'get', entity: this.entity, id });
    const row = extractOne(response);
    return row ? this.map(row) : null;
  }

  async create(item: Omit<T, 'id'> & { id?: string }): Promise<T> {
    this.ensureSupported('create');
    const response = await request({ action: 'create', entity: this.entity, data: toRemoteData(item) });
    const row = extractOne(response);
    if (!row) throw new Error('Google Sheets yeni kayıt döndürmedi.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return this.map(row);
  }

  async update(id: string, updates: Partial<T>): Promise<T> {
    this.ensureSupported('update');
    const response = await request({ action: 'update', entity: this.entity, id, data: toRemoteData(updates) });
    const row = extractOne(response);
    if (!row) throw new Error('Google Sheets güncellenen kaydı döndürmedi.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return this.map(row);
  }

  async delete(id: string): Promise<boolean> {
    if (PROTECTED_ADMIN_USER_IDS.has(String(id))) {
      throw new Error('Ana kurum yöneticisi hesabı silinemez.');
    }
    this.ensureSupported('delete');
    await request({ action: 'delete', entity: this.entity, id });
    this.invalidateReadCache();
    this.onMutationSuccess();
    return true;
  }
}

class GoogleOrganizationRepository extends GoogleSheetsRepository<Organization> implements IOrganizationRepository {
  constructor() {
    super('Kurumlar', mapOrganization, ['list']);
  }

  async getDefaultOrganization(): Promise<Organization | null> {
    const organizations = await this.getAll();
    return organizations[0] ?? null;
  }
}

class GoogleUserRepository extends GoogleSheetsRepository<User> implements IUserRepository {
  constructor() {
    super('Kullanicilar', mapUser, ['list', 'get', 'create', 'update', 'delete']);
  }

  async findByUsername(username: string): Promise<User | null> {
    return (await this.getAll((user) => user.username === username))[0] ?? null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalizedEmail = email.trim().toLowerCase();
    return (await this.getAll((user) => user.email.toLowerCase() === normalizedEmail))[0] ?? null;
  }

  async setActiveStatus(userId: string, isActive: boolean): Promise<boolean> {
    await this.update(userId, { isActive, updatedAt: new Date().toISOString() });
    return true;
  }
}

class GoogleStudentRepository extends GoogleSheetsRepository<StudentProfile> implements IStudentProfileRepository {
  constructor() {
    super('Ogrenciler', mapStudent, ['list', 'get', 'create', 'update']);
  }

  async getByUserId(userId: string): Promise<StudentProfile | null> {
    return (await this.getAll((student) => student.userId === userId))[0] ?? null;
  }

  async getByClassId(classId: string): Promise<StudentProfile[]> {
    return this.getAll((student) => student.classId === classId);
  }
}

class GoogleTeacherRepository extends GoogleSheetsRepository<TeacherProfile> implements ITeacherProfileRepository {
  private readonly pendingUserIds = new Set<string>();

  constructor() {
    super('Ogretmenler', mapTeacher, ['list', 'get', 'create', 'update', 'delete']);
  }

  async getByUserId(userId: string): Promise<TeacherProfile | null> {
    return (await this.getAll((teacher) => teacher.userId === userId))[0] ?? null;
  }

  override async create(item: Omit<TeacherProfile, 'id'> & { id?: string }): Promise<TeacherProfile> {
    if (!item.userId) throw new Error('Öğretmen profili için kullanıcı kimliği zorunludur.');
    if (item.organizationId !== 'kurum-1') throw new Error('Öğretmen profili yalnızca kurum-1 organizasyonunda oluşturulabilir.');
    if (this.pendingUserIds.has(item.userId)) throw new Error('Bu kullanıcı için öğretmen profili zaten kayıtlı.');
    this.pendingUserIds.add(item.userId);
    try {
      const existing = await this.getAllFresh((teacher) => teacher.userId === item.userId);
      if (existing[0]) throw new Error('Bu kullanıcı için öğretmen profili zaten kayıtlı.');
      return await super.create(item);
    } finally {
      this.pendingUserIds.delete(item.userId);
    }
  }

  async getByBranch(branch: string): Promise<TeacherProfile[]> {
    return this.getAll((teacher) => teacher.branch === branch);
  }
}

class GoogleTeacherClassRelationRepository extends GoogleSheetsRepository<TeacherClassRelation> implements ITeacherClassRelationRepository {
  private readonly pendingKeys = new Set<string>();

  constructor() {
    super('OgretmenSinifIliskileri', mapTeacherClassRelation, ['list', 'get', 'create', 'delete']);
  }

  private key(item: Pick<TeacherClassRelation, 'teacherId' | 'classId' | 'subjectId' | 'organizationId'>): string {
    return [item.teacherId, item.classId, item.subjectId, item.organizationId || 'kurum-1'].join('|');
  }

  override async create(item: Omit<TeacherClassRelation, 'id'> & { id?: string }): Promise<TeacherClassRelation> {
    const key = this.key(item);
    if (this.pendingKeys.has(key)) throw new Error('Bu öğretmen, sınıf ve ders için aktif atama zaten mevcut.');
    this.pendingKeys.add(key);
    try {
      const existing = await this.getAllFresh((relation) => relation.isActive !== false && this.key(relation) === key);
      if (existing.length > 0) throw new Error('Bu öğretmen, sınıf ve ders için aktif atama zaten mevcut.');
      const { organizationId: _organizationId, isActive: _isActive, updatedAt: _updatedAt, ...sheetItem } = item;
      return super.create(sheetItem);
    } finally {
      this.pendingKeys.delete(key);
    }
  }

  async getByTeacherId(teacherId: string): Promise<TeacherClassRelation[]> {
    return this.getAll((relation) => relation.teacherId === teacherId && relation.isActive !== false);
  }

  async getByClassId(classId: string): Promise<TeacherClassRelation[]> {
    return this.getAll((relation) => relation.classId === classId && relation.isActive !== false);
  }
}

class GoogleClassRepository extends GoogleSheetsRepository<Class> implements IClassRepository {
  constructor() {
    super('Siniflar', mapClass, ['list', 'get']);
  }

  async getByGradeLevel(gradeLevel: number): Promise<Class[]> {
    return this.getAll((classItem) => classItem.gradeLevel === gradeLevel);
  }
}

class GoogleSubjectRepository extends GoogleSheetsRepository<Subject> implements ISubjectRepository {
  constructor() {
    super('Dersler', mapSubject, ['list', 'get']);
  }

  async getByCode(code: string): Promise<Subject | null> {
    const normalizedCode = code.trim().toUpperCase();
    return (await this.getAll((subject) => subject.code.trim().toUpperCase() === normalizedCode))[0] ?? null;
  }
}

class GoogleResourceRepository extends GoogleSheetsRepository<Resource> implements IResourceRepository {
  constructor() {
    super('Kaynaklar', mapResource, ['list', 'get', 'create', 'update']);
  }

  async getBySubjectId(subjectId: string): Promise<Resource[]> {
    return this.getAll((resource) => resource.subjectId === subjectId && !resource.isDeleted);
  }

  async getActiveResources(): Promise<Resource[]> {
    return this.getAll((resource) => !resource.isDeleted && !resource.isArchived && resource.status !== 'ARCHIVED');
  }

  async archive(resourceId: string): Promise<Resource> {
    return this.update(resourceId, {
      isArchived: true,
      status: 'ARCHIVED',
      updatedAt: new Date().toISOString(),
    });
  }
}

class GoogleResourceTopicRepository extends GoogleSheetsRepository<ResourceTopic> implements IResourceTopicRepository {
  constructor() {
    super('KaynakKonulari', mapResourceTopic, ['list', 'get', 'create', 'update', 'delete']);
  }

  async getByResourceId(resourceId: string): Promise<ResourceTopic[]> {
    return (await this.getAll((topic) => topic.resourceId === resourceId))
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }
}

class GoogleStudentResourceRepository extends GoogleSheetsRepository<StudentResource> implements IStudentResourceRepository {
  private readonly pendingAssignmentKeys = new Set<string>();

  constructor() {
    super('OgrenciKaynakAtamalari', mapStudentResource, ['list', 'get', 'create', 'update', 'delete']);
  }

  override async create(item: Omit<StudentResource, 'id'> & { id?: string }): Promise<StudentResource> {
    const key = `${item.studentId}|${item.resourceId}`;
    if (this.pendingAssignmentKeys.has(key)) {
      throw new Error('Bu kaynak öğrenciye zaten atanıyor.');
    }
    this.pendingAssignmentKeys.add(key);
    try {
      const existing = await this.getAllFresh((assignment) =>
        assignment.studentId === item.studentId
        && assignment.resourceId === item.resourceId
        && assignment.status === 'ACTIVE'
      );
      if (existing[0]) return existing[0];
      return await super.create(item);
    } finally {
      this.pendingAssignmentKeys.delete(key);
    }
  }

  async getByStudentId(studentId: string): Promise<StudentResource[]> {
    return this.getAll((studentResource) => studentResource.studentId === studentId);
  }

  async getByStudentAndResource(studentId: string, resourceId: string): Promise<StudentResource | null> {
    return (await this.getAllFresh((studentResource) => studentResource.studentId === studentId && studentResource.resourceId === resourceId))[0] ?? null;
  }
}

export function extractRows(response: unknown): RemoteItem[] {
  if (Array.isArray(response)) return response.filter(isRemoteItem);
  if (!response || typeof response !== 'object') return [];

  // Apps Script deployments may wrap list results as data, rows, values or
  // result. Accept the supported wrappers instead of silently treating a
  // successful response as an empty collection.
  const record = response as Record<string, unknown>;
  for (const key of ['data', 'rows', 'items', 'values', 'records', 'result']) {
    const candidate = record[key];
    if (Array.isArray(candidate)) return candidate.filter(isRemoteItem);
    if (candidate && typeof candidate === 'object') {
      const nestedRows = extractRows(candidate);
      if (nestedRows.length > 0) return nestedRows;
    }
  }
  return [];
}

function isRemoteItem(value: unknown): value is RemoteItem {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function extractOne(response: unknown): RemoteItem | null {
  if (response && typeof response === 'object' && (response as { data?: unknown }).data && !Array.isArray((response as { data: unknown }).data)) {
    return (response as { data: RemoteItem }).data;
  }
  return response && typeof response === 'object' && !Array.isArray(response) ? response as RemoteItem : null;
}

function extractInitialSnapshot(response: unknown): GoogleInitialSnapshot {
  const container = response && typeof response === 'object' && !Array.isArray(response)
    ? (response as { data?: unknown }).data
    : undefined;
  if (!container || typeof container !== 'object' || Array.isArray(container)) {
    throw new Error('Google Sheets snapshot geçerli veri döndürmedi.');
  }
  const data = container as Record<string, unknown>;
  const collection = (key: string): RemoteItem[] => {
    const rows = data[key];
    if (!Array.isArray(rows)) throw new Error(`Google Sheets snapshot ${key} listesini döndürmedi.`);
    return rows.filter(isRemoteItem);
  };
  return {
    organizations: collection('organizations').map(mapOrganization),
    users: collection('users').map(mapUser),
    studentProfiles: collection('studentProfiles').map(mapStudent),
    teacherProfiles: collection('teacherProfiles').map(mapTeacher),
    teacherClassRelations: collection('teacherClassRelations').map(mapTeacherClassRelation),
    classes: collection('classes').map(mapClass),
    subjects: collection('subjects').map(mapSubject),
    resources: collection('resources').map(mapResource),
    resourceTopics: collection('resourceTopics').map(mapResourceTopic),
    studentResources: Array.isArray(data.studentResources)
      ? data.studentResources.filter(isRemoteItem).map(mapStudentResource)
      : undefined,
  };
}

async function request(payload: ApiRequest): Promise<unknown> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch('/api/sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Google Sheets servisi geçerli JSON döndürmedi.');
    }
    if (!response.ok || !parsed || typeof parsed !== 'object' || (parsed as { success?: unknown }).success === false) {
      const message = parsed && typeof parsed === 'object' && typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : 'Google Sheets isteği başarısız oldu.';
      throw new Error(message);
    }
    return parsed;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Google Sheets isteği zaman aşımına uğradı.');
    }
    if (error instanceof TypeError) {
      throw new Error('Google Sheets servisine ulaşılamadı.');
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

export class GoogleSheetsDataStore implements IDataStore {
  public organizations: IOrganizationRepository;
  public users: IUserRepository;
  public studentProfiles: IStudentProfileRepository;
  public teacherProfiles: ITeacherProfileRepository;
  public teacherClassRelations: ITeacherClassRelationRepository;
  public classes: IClassRepository;
  public subjects: ISubjectRepository;
  public resources: IResourceRepository;
  public resourceTopics: IResourceTopicRepository;
  public studentResources: IStudentResourceRepository;
  private readonly fallback: LocalStorageDataStore;
  private initialSnapshotCache?: { expiresAt: number; snapshot: GoogleInitialSnapshot };
  private initialSnapshotInFlight?: Promise<GoogleInitialSnapshot>;

  constructor(fallback: LocalStorageDataStore) {
    this.fallback = fallback;
    this.organizations = new GoogleOrganizationRepository();
    this.users = new GoogleUserRepository();
    this.studentProfiles = new GoogleStudentRepository();
    this.teacherProfiles = new GoogleTeacherRepository();
    this.teacherClassRelations = new GoogleTeacherClassRelationRepository();
    this.classes = new GoogleClassRepository();
    this.subjects = new GoogleSubjectRepository();
    this.resources = new GoogleResourceRepository();
    this.resourceTopics = new GoogleResourceTopicRepository();
    this.studentResources = new GoogleStudentResourceRepository();
    const repositories = [
      this.organizations,
      this.users,
      this.studentProfiles,
      this.teacherProfiles,
      this.teacherClassRelations,
      this.classes,
      this.subjects,
      this.resources,
      this.resourceTopics,
      this.studentResources,
    ];
    repositories.forEach((repository) => {
      (repository as unknown as GoogleSheetsRepository<object>).setMutationSuccessHandler(() => this.invalidateInitialSnapshotCache());
    });
  }

  get teacherStudentRelations() { return this.fallback.teacherStudentRelations; }
  get teacherResources() { return this.fallback.teacherResources; }
  get studentCompletedPages() { return this.fallback.studentCompletedPages; }
  get weeklyPlans() { return this.fallback.weeklyPlans; }
  get dailyTasks() { return this.fallback.dailyTasks; }
  get studyRecords() { return this.fallback.studyRecords; }
  get notifications() { return this.fallback.notifications; }
  get auditLogs() { return this.fallback.auditLogs; }
  get appSettings() { return this.fallback.appSettings; }

  async getInitialSnapshot(): Promise<GoogleInitialSnapshot> {
    if (this.initialSnapshotCache && this.initialSnapshotCache.expiresAt > Date.now()) {
      return cloneInitialSnapshot(this.initialSnapshotCache.snapshot);
    }
    if (this.initialSnapshotInFlight) return this.initialSnapshotInFlight.then(cloneInitialSnapshot);

    const snapshotRequest = request({ action: 'snapshot' }).then(extractInitialSnapshot);
    this.initialSnapshotInFlight = snapshotRequest;
    try {
      const snapshot = await snapshotRequest;
      this.initialSnapshotCache = {
        snapshot: cloneInitialSnapshot(snapshot),
        expiresAt: Date.now() + GOOGLE_SHEETS_READ_CACHE_TTL_MS,
      };
      return cloneInitialSnapshot(snapshot);
    } finally {
      if (this.initialSnapshotInFlight === snapshotRequest) this.initialSnapshotInFlight = undefined;
    }
  }

  private invalidateInitialSnapshotCache(): void {
    this.initialSnapshotCache = undefined;
  }

  async isReady(): Promise<boolean> { return true; }
  async sync(): Promise<{ success: boolean; syncedAt: string }> {
    return { success: true, syncedAt: new Date().toISOString() };
  }
  async resetToInitial(): Promise<boolean> { return this.fallback.resetToInitial(); }
}

function cloneInitialSnapshot(snapshot: GoogleInitialSnapshot): GoogleInitialSnapshot {
  return {
    organizations: [...snapshot.organizations],
    users: [...snapshot.users],
    studentProfiles: [...snapshot.studentProfiles],
    teacherProfiles: [...snapshot.teacherProfiles],
    teacherClassRelations: [...snapshot.teacherClassRelations],
    classes: [...snapshot.classes],
    subjects: [...snapshot.subjects],
    resources: [...snapshot.resources],
    resourceTopics: [...snapshot.resourceTopics],
    studentResources: snapshot.studentResources ? [...snapshot.studentResources] : undefined,
  };
}
