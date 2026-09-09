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
    id: 'org-1',
    name: 'Tarhan Koleji',
    code: 'TARHAN-2026',
    logoUrl: '',
    createdAt: '2026-01-15T08:00:00Z',
  },
];

export const initialUsers: User[] = [
  {
    id: 'user-admin-kurum',
    email: 'nuri.kara@tarhankoleji.k12.tr',
    fullName: 'Nuri Kara',
    role: 'INSTITUTE_ADMIN',
    organizationId: 'org-1',
    createdAt: '2026-01-01T08:00:00Z',
    isActive: true,
  },
];

export const initialClasses: Class[] = [];
export const initialSubjects: Subject[] = [];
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
