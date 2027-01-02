import {AdminSchoolAnnouncements} from './AdminSchoolAnnouncements';
import React, { useState } from 'react';
import {useAdminReportScope} from '../../hooks/useAdminReportScope';
import { 
  Building2, 
  Users, 
  GraduationCap, 
  CheckCircle2, 
  TrendingUp, 
  AlertTriangle, 
  ChevronRight, 
  ArrowUpRight,
  Plus,
  BookOpen,
  Database,
  BarChart3,
  ClipboardList,
  ShieldCheck,
} from 'lucide-react';
import { DatabaseStatusModal } from '../common/DatabaseStatusModal';
import { HomeTileGrid } from '../common/HomeTileGrid';
import {isTaskIncludedInMetrics} from '../../utils/taskMetricEligibility';
import {useExamResultsFeatureStatus} from '../../hooks/useExamResultsFeatureStatus';

interface InstituteDashboardProps {
  onSelectClass: (classId: string) => void;
  onNavigateTab: (tab: string) => void;
  onManageEducationAccess?: () => void;
}

export const InstituteDashboard: React.FC<InstituteDashboardProps> = ({ onSelectClass, onNavigateTab, onManageEducationAccess }) => {
  const { 
    status,
    currentUser, 
    organizations, 
    classes, 
    studentProfiles, 
    teacherProfiles, 
    users, 
    dailyTasks, 
    studyRecords 
  } = useAdminReportScope(true);
  const {enabled: examResultsEnabled} = useExamResultsFeatureStatus();

  const currentOrg = organizations.find((organization) => organization.id === currentUser.organizationId);
  const institutionUsers = users.filter((user) => user.organizationId === currentOrg?.id);
  const institutionUserIds = new Set(institutionUsers.map((user) => user.id));
  const institutionStudents = studentProfiles.filter((student) => institutionUserIds.has(student.userId));
  const institutionTeachers = teacherProfiles.filter((teacher) => institutionUserIds.has(teacher.userId));
  const institutionTeacherCount = new Set(institutionTeachers.map(teacher=>teacher.userId)).size;
  const institutionClasses = classes.filter((classItem) => classItem.organizationId === currentOrg?.id);
  const [isDbModalOpen, setIsDbModalOpen] = useState(false);

  // Overall statistics
  const metricTasks = dailyTasks.filter(isTaskIncludedInMetrics);
  const totalTasks = metricTasks.length;
  const completedTasks = metricTasks.filter((t) => t.isCompleted).length;
  const overallRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div className="admin-overview tarhan-home-page-only space-y-6">
      {status}
      <HomeTileGrid
        subtitle={`${currentOrg?.name || 'Akademik Yönetim'} · Hoş geldiniz, ${currentUser.fullName.split(' ')[0]}`}
        onNavigate={tab => {
          if (tab === 'admin-education-access') onManageEducationAccess?.();
          else onNavigateTab(tab);
        }}
        items={[
          {tab:'admin-classes',title:'Sınıflar',detail:status ? undefined : `${institutionClasses.length} sınıf`,description:'Şubeleri ve sınıf bilgilerini yönetin.',Icon:Building2},
          {tab:'admin-students',title:'Öğrenciler',detail:status ? undefined : `${institutionStudents.length} öğrenci`,description:'Öğrenci kayıtlarına ve profillerine ulaşın.',Icon:Users},
          ...(examResultsEnabled === true ? [{tab:'admin-exam-results',title:'Deneme Sonuçları',description:'PDF yükleyin ve ders sonuçlarını kaydedin.',Icon:ClipboardList}] : []),
          {tab:'admin-teachers',title:'Öğretmenler',detail:status ? undefined : `${institutionTeacherCount} öğretmen`,description:'Branş ve öğretmen atamalarını yönetin.',Icon:GraduationCap},
          ...(onManageEducationAccess ? [{tab:'admin-education-access',title:'Kademe Yetkileri',description:'Kurum hesaplarının ortaokul ve lise erişimini düzenleyin.',Icon:ShieldCheck}] : []),
          {tab:'admin-resources',title:'Kaynaklar',description:'Kitap ve kaynak atamalarını yönetin.',Icon:BookOpen},
          {tab:'admin-tasks',title:'Ödev Takibi',description:'Ödevleri ve onayları inceleyin.',Icon:CheckCircle2},
          {tab:'admin-student-memberships',title:'Katılım Tarihleri',description:'Kanıtlı sınıf başlangıç tarihlerini doğrulayın.',Icon:AlertTriangle},
          {tab:'admin-reports',title:'Raporlar',description:'Akademik ilerlemeyi görüntüleyin.',Icon:BarChart3},
          {tab:'admin-data-management',title:'Veri Yönetimi',description:'Kurum verilerini düzenleyin.',Icon:Database},
        ]}
      />
      <AdminSchoolAnnouncements/>
      {/* Top Banner */}
      <div className="tarhan-page-header admin-overview-hero">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="tarhan-eyebrow">
              AKADEMİK YÖNETİM
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">{currentOrg?.name}</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Genel Bakış
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Öğrenciler, öğretmenler ve sınıflar için okulunuzun akademik takibini tek yerden yönetin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setIsDbModalOpen(true)}
            className="tarhan-button tarhan-button-secondary"
            title="Sistem durumunu görüntüle"
          >
            <Database className="w-4 h-4" />
            <span>Sistem Durumu</span>
          </button>
          <button
            onClick={() => onNavigateTab('admin-classes')}
            className="tarhan-button tarhan-button-primary"
          >
            <Users className="w-4 h-4" />
            Sınıfları Yönet
          </button>
        </div>
      </div>

      {!status && <>
      {/* KPI Cards */}
      <div className="admin-overview-metrics grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Toplam Öğrenci</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{institutionStudents.length}</span>
            <span className="text-xs text-slate-500 font-medium">kayıtlı öğrenci</span>
          </div>
          <div className="text-xs text-slate-400">{institutionClasses.length} sınıfta akademik takip</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Öğretmen Kadrosu</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{institutionTeacherCount}</span>
            <span className="text-xs text-slate-500 font-medium">branş öğretmeni</span>
          </div>
          <div className="text-xs text-slate-400">Öğretmen ve branş yönetimi</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Okul Geneli Ödev Tamamlama</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{totalTasks ? '%'+overallRate : 'Ödev yok'}</span>
            <span className="text-xs text-slate-500 font-medium">başarı</span>
          </div>
          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${overallRate}%` }} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Aktif Sınıf Sayısı</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{institutionClasses.length}</span>
            <span className="text-xs text-slate-500 font-medium">şube</span>
          </div>
          <div className="text-xs text-purple-700 font-medium">Sınıf bazında öğrenci takibi</div>
        </div>
      </div>

      {/* Sınıflar Karşılaştırma Tablosu */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900 text-base">Sınıfların Genel Durumu</h2>
            <p className="text-xs text-slate-500 mt-0.5">Öğrenci sayıları ve ödev tamamlama oranlarını karşılaştırın.</p>
          </div>
        </div>

        {/* Mobile card view (< sm) */}
        <div className="sm:hidden divide-y divide-slate-100">
          {institutionClasses.map((cls) => {
            const sInClass = studentProfiles.filter((s) => s.classId === cls.id);
            const sIds = sInClass.map((s) => s.id);
            const classTasks = dailyTasks.filter((t) => sIds.includes(t.studentId) && isTaskIncludedInMetrics(t));
            const classCompleted = classTasks.filter((t) => t.isCompleted).length;
            const rate = classTasks.length > 0 ? Math.round((classCompleted / classTasks.length) * 100) : 0;

            return (
              <div
                key={cls.id}
                onClick={() => onSelectClass(cls.id)}
                className="p-4 space-y-3 active:bg-slate-50 cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 font-bold text-xs flex items-center justify-center shrink-0">
                    {cls.name}
                  </span>
                  <span className="font-bold text-slate-900 text-sm truncate">{cls.name} Sınıfı</span>
                </div>
                <div className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">{sInClass.length} Öğrenci</span>
                  <span className="mx-1.5 text-slate-300">•</span>
                  <span>{classTasks.length} ödev</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800 shrink-0">{!sIds.length ? 'Sınıf boş' : !classTasks.length ? 'Ödev yok' : '%'+rate}</span>
                  <div className="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${rate >= 70 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                      style={{ width: `${rate}%` }}
                    />
                  </div>
                </div>
                <button className="w-full px-3 py-2 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg inline-flex items-center justify-center gap-1 transition-colors">
                  Sınıf Detayı <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold uppercase">
                <th className="py-3.5 px-6">Sınıf</th>
                <th className="py-3.5 px-4">Öğrenci Sayısı</th>
                <th className="py-3.5 px-4">Ödev Sayısı</th>
                <th className="py-3.5 px-4">Tamamlanma Oranı</th>
                <th className="py-3.5 px-6 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {institutionClasses.map((cls) => {
                const sInClass = studentProfiles.filter((s) => s.classId === cls.id);
                const sIds = sInClass.map((s) => s.id);
                const classTasks = dailyTasks.filter((t) => sIds.includes(t.studentId) && isTaskIncludedInMetrics(t));
                const classCompleted = classTasks.filter((t) => t.isCompleted).length;
                const rate = classTasks.length > 0 ? Math.round((classCompleted / classTasks.length) * 100) : 0;

                return (
                  <tr
                    key={cls.id}
                    onClick={() => onSelectClass(cls.id)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-4 px-6 font-bold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 font-bold text-xs flex items-center justify-center">
                          {cls.name}
                        </span>
                        <span>{cls.name} Sınıfı</span>
                      </div>
                    </td>
                    <td className="py-4 px-4 font-semibold text-slate-700">{sInClass.length} Öğrenci</td>
                    <td className="py-4 px-4 text-xs text-slate-600">{classTasks.length} ödev</td>
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800">{!sIds.length ? 'Sınıf boş' : !classTasks.length ? 'Ödev yok' : '%'+rate}</span>
                        <div className="w-24 bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${rate >= 70 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                            style={{ width: `${rate}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6 text-right">
                      <button className="px-3 py-1.5 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg inline-flex items-center gap-1 transition-colors">
                        Sınıf Detayı <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      </>}
      {/* Database & Multi-Tenant Status Modal */}
      <DatabaseStatusModal
        isOpen={isDbModalOpen}
        onClose={() => setIsDbModalOpen(false)}
      />
    </div>
  );
};

