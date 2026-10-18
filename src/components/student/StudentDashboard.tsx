import { distributeHomework, hasHomeworkPages } from '../../utils/homeworkSchedule';
import { assignedStudentBookIds } from '../../utils/activeStudentBooks';
import { getLocalToday, formatFullTurkishDate } from '../../utils/dateUtils';
import React from 'react';
import { useApp } from '../../context/AppContext';
import { CheckCircle2, Calendar, BookOpen, TrendingUp } from 'lucide-react';
import { HomeTileGrid } from '../common/HomeTileGrid';

interface StudentDashboardProps {
  onNavigateTab: (tab: string) => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({ onNavigateTab }) => {
  const {
    currentUser,
    studentProfiles,
    dailyTasks,
    resources,
    studentResources,
    classResourceAssignments,
    isTaskActiveOnDate,
    isTaskOverdue
  } = useApp();

  const currentStudent = studentProfiles.find((sp) => sp.userId === currentUser.id);
  const studentId = currentStudent?.id || 'sp-mehmet';
  const todayDateStr = getLocalToday();

  const todaysTasks = dailyTasks.filter(
    (task) => task.studentId === studentId
      && !task.isDeleted
      && (hasHomeworkPages(task)
        ? distributeHomework(task).some((day) => day.date === todayDateStr)
        : isTaskActiveOnDate(task, todayDateStr))
  );

  const completedTodayCount = todaysTasks.filter((task) => task.isCompleted).length;
  const todayCompletionRate = todaysTasks.length > 0
    ? Math.round((completedTodayCount / todaysTasks.length) * 100)
    : 0;

  const overdueCount = dailyTasks.filter(
    (task) => task.studentId === studentId && !task.isDeleted && isTaskOverdue(task, todayDateStr),
  ).length;

  const studentTasks = dailyTasks.filter((task) => task.studentId === studentId && !task.isDeleted);
  const completedOverallCount = studentTasks.filter((task) => task.isCompleted).length;
  const overallCompletionRate = studentTasks.length > 0
    ? Math.round((completedOverallCount / studentTasks.length) * 100)
    : 0;
  const firstName = currentUser.fullName.split(' ')[0] || currentUser.fullName;

  const myAssignedBookIds = assignedStudentBookIds(
    studentResources,
    classResourceAssignments,
    resources,
    studentId,
    currentStudent?.classId,
  );
  const myAssignedBooks = resources.filter((resource) => myAssignedBookIds.has(resource.id));

  return (
    <div className="tarhan-home-screen space-y-6">
      <HomeTileGrid
        eyebrow="Öğrenci Portalı"
        title={`Merhaba, ${firstName}`}
        subtitle={formatFullTurkishDate(todayDateStr)}
        aside={
          <>
            <span className="tarhan-home-chip"><strong>{todaysTasks.length}</strong> bugünkü görev</span>
            {todaysTasks.length > 0 && (
              <span className="tarhan-home-chip">
                <strong>{completedTodayCount}/{todaysTasks.length}</strong> tamamlandı
              </span>
            )}
            {overdueCount > 0 && (
              <span className="tarhan-home-chip is-warning">
                <strong>{overdueCount}</strong> geciken ödev
              </span>
            )}
          </>
        }
        onNavigate={onNavigateTab}
        items={[
          {
            tab: 'student-tasks',
            title: 'Ödevlerim',
            detail: todaysTasks.length > 0
              ? `${completedTodayCount}/${todaysTasks.length} görev tamamlandı`
              : 'Bugün için tanımlanmış görev yok',
            Icon: CheckCircle2,
            featured: true,
            badge: {label: todaysTasks.length > 0 ? 'Bugün' : 'Boş', tone: 'navy'},
            progress: todayCompletionRate,
            cta: todaysTasks.length > 0 ? 'Görevlerime git' : 'Haftalık programımı gör',
          },
          {tab:'student-weekly',title:'Haftalık Programım',detail:'Bu haftanın çalışma planı',Icon:Calendar,badge:{label:'Bu hafta',tone:'navy'}},
          {tab:'student-resources',title:'Kaynaklarım',detail:`${myAssignedBooks.length} atanmış kitap`,Icon:BookOpen,tone:'green',badge:{label:`${myAssignedBooks.length} kitap`,tone:'green'}},
          {tab:'student-performance',title:'Performansım',detail:`${completedOverallCount}/${studentTasks.length} görev tamamlandı`,Icon:TrendingUp,tone:'purple',badge:{label:`%${overallCompletionRate}`,tone:'purple'}},
        ]}
      />
    </div>
  );
};
