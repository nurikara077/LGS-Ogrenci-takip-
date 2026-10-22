import { getLocalToday, formatFullTurkishDate } from '../../utils/dateUtils';
import React from 'react';
import { useApp } from '../../context/AppContext';
import {getResourceDisplayName} from '../../utils/resourceDisplay';
import { BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, Plus, Users } from 'lucide-react';
import { HomeTileGrid, type HomeTileItem } from '../common/HomeTileGrid';

interface TeacherDashboardProps {
  onSelectStudent: (studentId: string) => void;
  onNavigateTab: (tab: string, taskFilter?: 'PENDING_VERIFICATION') => void;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ onNavigateTab }) => {
  const {
    currentUser,
    teacherProfiles,
    subjects,
    studentProfiles,
    users,
    resources,
    getTeacherStudents,
    getTeacherAssignedResources,
    getTeacherDashboardMetrics,
    getTaskRealization,
  } = useApp();

  const teacherProfile = teacherProfiles.find((profile) => profile.userId === currentUser.id);
  const subject = subjects.find((item) => item.id === teacherProfile?.branchSubjectId);
  const myStudents = getTeacherStudents(currentUser.id);
  const myResources = getTeacherAssignedResources(currentUser.id);
  const metrics = getTeacherDashboardMetrics(currentUser.id, getLocalToday());
  const pendingTasks = metrics.myTasks.filter((task) => getTaskRealization(task.id).verificationStatus === 'PENDING' && task.isCompleted);

  const today = getLocalToday();
  const actions: HomeTileItem[] = [
    {
      title: 'Ödev Planla',
      detail: pendingTasks.length > 0
        ? `${pendingTasks.length} kayıt onay bekliyor`
        : 'Yeni haftalık plan oluştur',
      description: 'Gelecek günler için ödev oluşturun.',
      tab: 'teacher-planner',
      Icon: CalendarDays,
      featured: true,
      badge: {label: 'Hızlı işlem', tone: 'navy'},
      cta: 'Plan oluştur',
    },
    {
      title: 'Öğrencilerim',
      detail: `${myStudents.length} öğrenci`,
      description: 'Sorumlu olduğunuz öğrenciler.',
      tab: 'teacher-students',
      Icon: Users,
      tone: 'navy',
      badge: {label: `${myStudents.length}`, tone: 'navy'},
    },
    {
      title: 'Ödevlerim',
      detail: `${metrics.myTasks.length} ödev`,
      description: 'Verilen ödevleri ve kayıtları inceleyin.',
      tab: 'teacher-tasks',
      Icon: CheckCircle2,
      tone: pendingTasks.length > 0 ? 'amber' : 'green',
      badge: pendingTasks.length > 0
        ? {label: `${pendingTasks.length} onay`, tone: 'amber'}
        : {label: 'Güncel', tone: 'green'},
    },
    {
      title: 'Kaynaklarım',
      detail: `${myResources.length} kaynak`,
      description: 'Öğrencilere atanan kitaplar.',
      tab: 'teacher-resources',
      Icon: BookOpen,
      tone: 'green',
      badge: {label: `${myResources.length}`, tone: 'green'},
    },
    {
      title: 'Raporlar',
      detail: 'Öğrenci ilerlemesi',
      description: 'Öğrencilerinizin gelişimini görün.',
      tab: 'teacher-reports',
      Icon: ClipboardCheck,
      tone: 'purple',
    },
    {
      title: 'Ödev Oluştur',
      detail: 'Tek öğrenci veya sınıf',
      description: 'Tekli ya da tarih aralıklı görev atayın.',
      tab: 'teacher-task-create',
      Icon: Plus,
      tone: 'red',
    },
  ];

  return (
    <div className="tarhan-teacher-home space-y-6">
      <HomeTileGrid
        eyebrow="Öğretmen Portalı"
        title={`Merhaba, ${currentUser.fullName.split(' ')[0]}`}
        subtitle={`${formatFullTurkishDate(today)}${subject?.name ? ` · ${subject.name} öğretmeni` : ''}`}
        aside={
          <>
            <span className="tarhan-home-chip"><strong>{myStudents.length}</strong> öğrenci</span>
            <span className={`tarhan-home-chip${pendingTasks.length > 0 ? ' is-warning' : ''}`}>
              <strong>{pendingTasks.length}</strong> onay bekleyen
            </span>
            <span className="tarhan-home-chip"><strong>{metrics.overdueTasksCount}</strong> geciken ödev</span>
          </>
        }
        items={actions}
        onNavigate={onNavigateTab}
      />

      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100">
          <div className="min-w-0">
            <h2 className="font-bold text-slate-900">Kontrol bekleyen kayıtlar</h2>
            <p className="mt-0.5 text-xs text-slate-500">Öğrenci kaydı girdikten sonra buradan inceleme ekranına geçin.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('teacher-tasks', 'PENDING_VERIFICATION')}
            className="shrink-0 text-xs font-semibold text-blue-700 hover:text-blue-800"
          >
            Kontrole git ({pendingTasks.length})
          </button>
        </div>

        {pendingTasks.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
            <p className="mt-2 text-sm font-semibold text-slate-800">Şu an bekleyen kayıt yok</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingTasks.slice(0, 5).map((task) => {
              const studentProfile = studentProfiles.find((student) => student.id === task.studentId);
              const studentUser = users.find((user) => user.id === studentProfile?.userId);
              const resource = resources.find((item) => item.id === task.resourceId);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onNavigateTab('teacher-tasks')}
                  className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900 truncate">{studentUser?.fullName || 'Öğrenci'}</span>
                    <span className="block mt-0.5 text-xs text-slate-500 truncate">{resource ? getResourceDisplayName(resource) : task.description || 'Çalışma görevi'}</span>
                  </span>
                  <ClipboardCheck className="w-4 h-4 text-amber-600 shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
