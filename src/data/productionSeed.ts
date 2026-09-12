import {
  AuditLog,
  Class,
  DailyTask,
  Notification,
  Organization,
  Resource,
  ResourceTopic,
  StudentCompletedPage,
  StudentProfile,
  StudentResource,
  StudyRecord,
  Subject,
  TeacherClassRelation,
  TeacherProfile,
  TeacherResource,
  TeacherStudentRelation,
  User,
  WeeklyPlan,
} from '../types';

export const initialOrganizations: Organization[] = [
  {
    id: 'kurum-1',
    name: 'Tarhan Koleji',
    code: 'TARHAN-2026',
    logoUrl: '',
    createdAt: '2026-01-15T08:00:00Z',
  },
  {
    id: 'org-1',
    name: 'Tarhan Koleji',
    code: 'TARHAN-2026',
    logoUrl: '',
    createdAt: '2026-01-15T08:00:00Z',
  },
];

export const PROTECTED_ADMIN_USER_ID = 'admin-nuri-kara';
export const LEGACY_PROTECTED_ADMIN_USER_IDS = ['user-admin-kurum'] as const;
export const PROTECTED_ADMIN_USER_IDS = new Set<string>([
  PROTECTED_ADMIN_USER_ID,
  ...LEGACY_PROTECTED_ADMIN_USER_IDS,
]);

export const initialUsers: User[] = [
  {
    id: PROTECTED_ADMIN_USER_ID,
    email: 'nuri.kara@tarhankoleji.k12.tr',
    fullName: 'Nuri Kara',
    role: 'INSTITUTE_ADMIN',
    organizationId: 'kurum-1',
    createdAt: '2026-01-01T08:00:00Z',
    isActive: true,
    mustChangePassword: false,
  },
];

const DEMO_USER_IDS = new Set([
  'user-teacher-ahmet',
  'user-teacher-ayse',
  'user-teacher-mehmet',
  'user-student-mehmet',
  'user-student-zeynep',
  'user-student-can',
  'user-student-burak',
  'user-teacher-izmir',
]);

const DEMO_USER_EMAILS = new Set([
  'ahmet.yilmaz@tarhankoleji.k12.tr',
  'ayse.demir@tarhankoleji.k12.tr',
  'mehmet.kaya@tarhankoleji.k12.tr',
  'mehmet.ogrenci@okul.k12.tr',
  'zeynep.ogrenci@okul.k12.tr',
  'can.berk@gmail.com',
  'burak.kaya@okul.k12.tr',
  'selim.izmir@izmirders.k12.tr',
]);

export function isDemoUser(user: Pick<User, 'id' | 'email'>): boolean {
  return DEMO_USER_IDS.has(user.id) || DEMO_USER_EMAILS.has(user.email.trim().toLowerCase());
}

export const initialClasses: Class[] = [
  {
    id: 'class-8a',
    name: '8-A',
    gradeLevel: 8,
    organizationId: 'kurum-1',
    academicYear: '2025-2026',
  },
];

// These keep teacher creation and class assignment usable until a remote
// Google Sheets Dersler list is available.
export const initialSubjects: Subject[] = [
  {id: 'subject-matematik', name: 'Matematik', code: 'MAT', colorHex: '#7C3AED'},
  {id: 'subject-turkce', name: 'Türkçe', code: 'TUR', colorHex: '#2563EB'},
  {id: 'subject-fen', name: 'Fen Bilimleri', code: 'FEN', colorHex: '#059669'},
  {id: 'subject-sosyal', name: 'Sosyal Bilgiler', code: 'SOS', colorHex: '#D97706'},
  {id: 'subject-ingilizce', name: 'İngilizce', code: 'ING', colorHex: '#DB2777'},
  {id: 'subject-din', name: 'Din Kültürü', code: 'DIN', colorHex: '#64748B'},
];
export const initialTeacherProfiles: TeacherProfile[] = [];

export const initialStudentProfiles: StudentProfile[] = [];
export const initialTeacherClassRelations: TeacherClassRelation[] = [];
export const initialTeacherStudentRelations: TeacherStudentRelation[] = [];
export const initialResources: Resource[] = [];
export const initialTeacherResources: TeacherResource[] = [];
export const initialResourceTopics: ResourceTopic[] = [];
export const initialStudentResources: StudentResource[] = [];
export const initialStudentCompletedPages: StudentCompletedPage[] = [];
export const initialWeeklyPlans: WeeklyPlan[] = [];
export const initialDailyTasks: DailyTask[] = [];
export const initialStudyRecords: StudyRecord[] = [];
export const initialNotifications: Notification[] = [];
export const initialAuditLogs: AuditLog[] = [];
