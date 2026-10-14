import { getLocalToday } from '../../utils/dateUtils';
import React from 'react';
import { useApp } from '../../context/AppContext';
import {getResourceDisplayName} from '../../utils/resourceDisplay';
import { BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, Users } from 'lucide-react';
import { HomeTileGrid } from '../common/HomeTileGrid';

interface TeacherDashboardProps {
  onSelectStudent: (studentId: string) => void;
  onNavigateTab: (tab: string) => void;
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

  const actions = [
    {
      title: 'Öğrencilerim',
      detail: `${myStudents.length} öğrenci`,
      description: 'Sorumlu olduğunuz öğrenciler.',
      tab: 'teacher-students',
      icon: Users,
    },
    {
      title: 'Kaynaklarım',
      detail: `${myResources.length} kaynak`,
      description: 'Sorumlu olduğunuz öğrencilere atanan kitaplar.',
      tab: 'teacher-resources',
      icon: BookOpen,
    },
    {
      title: 'Ödevlerim',
      detail: `${metrics.myTasks.length} ödev`,
      description: 'Verilen ödevleri ve kayıtları inceleyin.',
      tab: 'teacher-tasks',
      icon: CheckCircle2,
    },
    {
      title: 'Raporlar',
      detail: 'Öğrenci ilerlemesi',
      description: 'Öğrencilerinizin gelişimini görün.',
      tab: 'teacher-reports',
      icon: ClipboardCheck,
    },
    {
      title: 'Ödev Planla',
      detail: 'Haftalık plan',
      description: 'Gelecek günler için ödev oluşturun.',
      tab: 'teacher-planner',
      icon: CalendarDays,
    },
  ];

  return (
    <div className="tarhan-home-page-only space-y-6">
      <HomeTileGrid
        subtitle={`${subject?.name || 'Branş'} öğretmeni · Hoş geldiniz, ${currentUser.fullName.split(' ')[0]}`}
        items={actions.map(({icon: Icon, ...action}) => ({...action, Icon}))}
        onNavigate={onNavigateTab}
      />

      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-5 flex items-center justify-between gap-4 border-b border-slate-100">
          <div>
            <h2 className="font-bold text-slate-900">Kontrol bekleyen kayıtlar</h2>
            <p className="mt-0.5 text-xs text-slate-500">Öğrenci kaydı girdikten sonra buradan inceleme ekranına geçin.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('teacher-tasks')}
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
