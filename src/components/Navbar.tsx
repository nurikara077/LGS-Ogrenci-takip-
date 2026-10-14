import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  GraduationCap, 
  Bell, 
  CheckCircle2, 
  BookOpen, 
  Calendar, 
  Users, 
  BarChart3, 
  Building2, 
  Sparkles,
  Layers,
  LogOut,
  AlertTriangle,
  House,
} from 'lucide-react';
import { getLocalToday } from '../utils/dateUtils';
import { QuickSwitchModal } from './common/QuickSwitchModal';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenNotifications: () => void;
  onNavigateToOverdueTasks: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, setActiveTab, onOpenNotifications, onNavigateToOverdueTasks }) => {
  const {
    currentUser,
    logout,
    notifications,
    dailyTasks,
    studentProfiles,
    isTaskOverdue,
  } = useApp();

  const navRef = useRef<HTMLElement>(null);
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const updateNavHeight = () => {
      document.documentElement.style.setProperty(
        '--tarhan-nav-height',
        `${Math.ceil(nav.getBoundingClientRect().height)}px`,
      );
    };
    updateNavHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateNavHeight);
      observer.observe(nav);
      return () => {
        observer.disconnect();
        document.documentElement.style.removeProperty('--tarhan-nav-height');
      };
    }

    window.addEventListener('resize', updateNavHeight);
    return () => {
      window.removeEventListener('resize', updateNavHeight);
      document.documentElement.style.removeProperty('--tarhan-nav-height');
    };
  }, []);

  const homeTab = currentUser.role === 'TEACHER'
    ? 'teacher-dashboard'
    : currentUser.role === 'STUDENT'
      ? 'student-dashboard'
      : 'admin-dashboard';
  const isHomeTab = activeTab === homeTab;

  const unreadNotifs = notifications.filter((n) => n.userId === currentUser.id && !n.isRead).length;

  const currentStudent = studentProfiles.find((sp) => sp.userId === currentUser.id);
  const overdueCount = currentUser.role === 'STUDENT' && currentStudent
    ? dailyTasks.filter((t) => t.studentId === currentStudent.id && !t.isDeleted && isTaskOverdue(t, getLocalToday())).length
    : 0;

  const roleLabelMap: Record<string, string> = {
    TEACHER: 'Öğretmen',
    STUDENT: 'Öğrenci',
    INSTITUTE_ADMIN: 'Kurum Yöneticisi',
  };

  return (
    <header className="tarhan-nav sticky top-0 z-40">
      <div className="tarhan-nav-container">
        <div className="tarhan-nav-grid">
          {/* Logo & App Brand */}
          <div className="tarhan-brand">
            <img
              src="/images/tarhan-logo.png"
              alt="Özel Tarhan Koleji 1959"
              className="w-10 h-10 sm:w-11 sm:h-11 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="tarhan-brand-name">Tarhan360</span>
              </div>
              <p className="tarhan-brand-subtitle">Başakşehir Tarhan Koleji · Öğrenci Portalı</p>
            </div>
          </div>

          {/* Navigation Links based on Role */}
          <nav className={`tarhan-desktop-links ${isHomeTab ? 'is-home' : ''}`} aria-label="Ana gezinme">
            {currentUser.role === 'TEACHER' && (
              <>
                <button
                  onClick={() => setActiveTab('teacher-dashboard')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'teacher-dashboard'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  Genel Bakış
                </button>
                <button
                  onClick={() => setActiveTab('teacher-students')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'teacher-students'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <Users className="w-4 h-4" />
                  Öğrencilerim
                </button>
                <button
                  onClick={() => setActiveTab('teacher-tasks')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'teacher-tasks'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Ödevlerim
                </button>
                <button
                  onClick={() => setActiveTab('teacher-resources')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'teacher-resources'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  Kaynaklarım
                </button>
                <button
                  onClick={() => setActiveTab('teacher-reports')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'teacher-reports'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  Raporlar
                </button>
              </>
            )}

            {currentUser.role === 'STUDENT' && (
              <>
                <button
                  onClick={() => setActiveTab('student-tasks')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'student-tasks'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Ödevlerim
                </button>
                <button
                  onClick={() => setActiveTab('student-weekly')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'student-weekly'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <Calendar className="w-4 h-4" />
                  Haftalık Programım
                </button>
                <button
                  onClick={onNavigateToOverdueTasks}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'student-overdue'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  Geciken Ödevler
                  {overdueCount > 0 && (
                    <span className="px-1.5 py-0.2 text-[10px] font-bold bg-rose-100 text-rose-700 rounded-full">
                      {overdueCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('student-resources')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'student-resources'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  Kaynaklarım
                </button>
                <button
                  onClick={() => setActiveTab('student-performance')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'student-performance'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  Performans
                </button>
              </>
            )}

            {currentUser.role === 'INSTITUTE_ADMIN' && (
              <>
                <button
                  onClick={() => setActiveTab('admin-dashboard')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'admin-dashboard'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  Genel Bakış
                </button>
                <button
                  onClick={() => setActiveTab('admin-classes')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'admin-classes'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  Sınıflar
                </button>
                <button
                  onClick={() => setActiveTab('admin-teachers')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'admin-teachers'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <Users className="w-4 h-4" />
                  Öğretmenler
                </button>
                <button
                  onClick={() => setActiveTab('admin-students')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'admin-students'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <Users className="w-4 h-4" />
                  Öğrenciler
                </button>
                <button
                  onClick={() => setActiveTab('admin-resources')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'admin-resources'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  Kaynaklar
                </button>
                <button
                  onClick={() => setActiveTab('admin-tasks')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'admin-tasks'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Ödevler
                </button>
                <button
                  onClick={() => setActiveTab('admin-reports')}
                  className={`tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    activeTab === 'admin-reports'
                      ? 'is-active'
                      : ''
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  Raporlar
                </button>
              </>
            )}
          </nav>

          {/* Right Action Bar */}
          <div className="tarhan-nav-actions">
            {!isHomeTab && <button
              type="button"
              onClick={() => setActiveTab(homeTab)}
              className="tarhan-home-return"
              aria-label="Tarhan360 ana sayfaya dön"
              title="Ana Sayfa"
            >
              <House className="w-4 h-4" />
              <span>Ana Sayfa</span>
            </button>}
            {/* Quick Menu Button */}
            {currentUser.role === 'INSTITUTE_ADMIN' && <button
              onClick={() => setIsQuickMenuOpen(true)}
              className="tarhan-quick-menu"
              title="Hızlı Menü - Öğrenci Seçimi"
              aria-label="Hızlı Menü"
            >
              <Sparkles className="w-4 h-4" />
              <span className="hidden sm:inline">Hızlı Menü</span>
            </button>}

            {/* Notification Bell */}
            <button
              onClick={onOpenNotifications}
              className="tarhan-action relative p-2 rounded-lg transition-colors"
              title="Bildirimler" aria-label="Bildirimler"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifs > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {unreadNotifs}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2.5">
              <div className="tarhan-profile">
                <div className="tarhan-user-name">{currentUser.fullName}</div>
                <span className="tarhan-user-role">
                  {roleLabelMap[currentUser.role]}
                </span>
              </div>
              <button
                type="button"
                onClick={logout}
                className="tarhan-action p-2 rounded-lg transition-colors"
                title="Oturumu Kapat"
                aria-label="Oturumu Kapat"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation Tabs */}
        <div className={`tarhan-mobile-tabs ${isHomeTab ? 'is-home' : ''}`}>
          {currentUser.role === 'TEACHER' && (
            <>
              <button
                onClick={() => setActiveTab('teacher-dashboard')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'teacher-dashboard' ? 'is-active' : ''
                }`}
              >
                Genel Bakış
              </button>
              <button
                onClick={() => setActiveTab('teacher-students')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'teacher-students' ? 'is-active' : ''
                }`}
              >
                Öğrencilerim
              </button>
              <button
                onClick={() => setActiveTab('teacher-tasks')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'teacher-tasks' ? 'is-active' : ''
                }`}
              >
                Ödevlerim
              </button>
              <button
                onClick={() => setActiveTab('teacher-resources')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'teacher-resources' ? 'is-active' : ''
                }`}
              >
                Kaynaklarım
              </button>
              <button
                onClick={() => setActiveTab('teacher-reports')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'teacher-reports' ? 'is-active' : ''
                }`}
              >
                Raporlar
              </button>
            </>
          )}

          {currentUser.role === 'STUDENT' && (
            <>
              <button
                onClick={() => setActiveTab('student-tasks')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 flex items-center gap-1 ${
                  activeTab === 'student-tasks' ? 'is-active' : ''
                }`}
              >
                <span>Ödevlerim</span>
                {overdueCount > 0 && (
                  <span className="px-1.5 py-0.2 text-[10px] font-bold bg-rose-100 text-rose-700 rounded-full">
                    {overdueCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab('student-weekly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'student-weekly' ? 'is-active' : ''
                }`}
              >
                Haftalık Programım
              </button>
              <button onClick={onNavigateToOverdueTasks}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${activeTab === 'student-overdue' ? 'is-active' : ''}`}>
                Geciken Ödevler {overdueCount > 0 ? `(${overdueCount})` : ''}
              </button>
              <button
                onClick={() => setActiveTab('student-resources')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'student-resources' ? 'is-active' : ''
                }`}
              >
                Kaynaklarım
              </button>
              <button
                onClick={() => setActiveTab('student-performance')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'student-performance' ? 'is-active' : ''
                }`}
              >
                Performans
              </button>
            </>
          )}

          {currentUser.role === 'INSTITUTE_ADMIN' && (
            <>
              <button
                onClick={() => setActiveTab('admin-dashboard')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'admin-dashboard' ? 'is-active' : ''
                }`}
              >
                Genel Bakış
              </button>
              <button
                onClick={() => setActiveTab('admin-classes')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'admin-classes' ? 'is-active' : ''
                }`}
              >
                Sınıflar
              </button>
              <button
                onClick={() => setActiveTab('admin-teachers')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'admin-teachers' ? 'is-active' : ''
                }`}
              >
                Öğretmenler
              </button>
              <button
                onClick={() => setActiveTab('admin-students')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'admin-students' ? 'is-active' : ''
                }`}
              >
                Öğrenciler
              </button>
              <button
                onClick={() => setActiveTab('admin-resources')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'admin-resources' ? 'is-active' : ''
                }`}
              >
                Kaynaklar
              </button>
              <button
                onClick={() => setActiveTab('admin-tasks')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'admin-tasks' ? 'is-active' : ''
                }`}
              >
                Ödevler
              </button>
              <button
                onClick={() => setActiveTab('admin-reports')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                  activeTab === 'admin-reports' ? 'is-active' : ''
                }`}
              >
                Raporlar
              </button>
            </>
          )}
        </div>
      </div>

      {currentUser.role === 'INSTITUTE_ADMIN' && <QuickSwitchModal
        isOpen={isQuickMenuOpen}
        onClose={() => setIsQuickMenuOpen(false)}
      />}
    </header>
  );
};
