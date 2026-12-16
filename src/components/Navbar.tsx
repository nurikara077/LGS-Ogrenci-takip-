import React from 'react';
import { ArrowLeft, Bell, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { groupNotificationsForDisplay } from '../utils/notificationDisplay';
import { SCHOOL_LEVEL_LABELS, type SchoolLevel } from '../utils/schoolLevelScope';

interface NavbarProps {
  activeTab: string;
  onBack: () => void;
  onOpenNotifications: () => void;
  schoolPortal?: {levels: SchoolLevel[]; level: SchoolLevel | null; busy: boolean; onChange: (level: SchoolLevel) => void};
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, onBack, onOpenNotifications, schoolPortal }) => {
  const { currentUser, isLoggingOut, logout, notifications } = useApp();
  const homeTab = currentUser.role === 'TEACHER'
    ? 'teacher-dashboard'
    : currentUser.role === 'STUDENT'
      ? 'student-dashboard'
      : 'admin-dashboard';
  const isHomeTab = activeTab === homeTab;

  const scopedPortal = currentUser.role === 'TEACHER' ? schoolPortal : undefined;
  const unreadNotifs = scopedPortal ? 0 : groupNotificationsForDisplay(
    notifications.filter((notification) => notification.userId === currentUser.id),
  ).filter((group) => group.items.some((notification) => !notification.isRead)).length;

  const roleLabelMap: Record<string, string> = {
    TEACHER: 'Öğretmen',
    STUDENT: 'Öğrenci',
    INSTITUTE_ADMIN: 'Kurum Yöneticisi',
  };
  const portalLabelMap: Record<string, string> = {
    TEACHER: 'Öğretmen Portalı',
    STUDENT: 'Öğrenci Portalı',
    INSTITUTE_ADMIN: 'Yönetim Portalı',
  };

  return (
    <header className="tarhan-nav sticky top-0 z-40">
      <div className="tarhan-nav-container">
        <div className="tarhan-nav-grid">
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
              <p className="tarhan-brand-subtitle">Başakşehir Tarhan Koleji · {scopedPortal?.level ? `${SCHOOL_LEVEL_LABELS[scopedPortal.level]} Öğretmen Portalı` : portalLabelMap[currentUser.role]}</p>
            </div>
          </div>

          <div className="tarhan-nav-actions">
            {scopedPortal && scopedPortal.levels.length === 2 && (
              <div className="tarhan-school-switch" role="group" aria-label="Okul kademesi">
                {scopedPortal.levels.map(level => (
                  <button key={level} type="button" aria-pressed={scopedPortal.level === level}
                    disabled={scopedPortal.busy} onClick={() => scopedPortal.onChange(level)}>
                    {SCHOOL_LEVEL_LABELS[level]}
                  </button>
                ))}
              </div>
            )}
            {!isHomeTab && (
              <button
                type="button"
                onClick={onBack}
                className="tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5"
                aria-label="Geri"
                title="Geri"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Geri</span>
              </button>
            )}

            {!scopedPortal && <button
              onClick={onOpenNotifications}
              className="tarhan-action relative p-2 rounded-lg transition-colors"
              title="Bildirimler"
              aria-label="Bildirimler"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifs > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {unreadNotifs}
                </span>
              )}
            </button>}

            <div className="flex items-center gap-2.5">
              <div className="tarhan-profile">
                <div className="tarhan-user-name">{currentUser.fullName}</div>
                <span className="tarhan-user-role">{roleLabelMap[currentUser.role]}</span>
              </div>
              <button
                type="button"
                onClick={logout}
                disabled={isLoggingOut}
                aria-busy={isLoggingOut}
                className="tarhan-action p-2 rounded-lg transition-colors"
                title={isLoggingOut ? 'Oturum kapatılıyor' : 'Oturumu Kapat'}
                aria-label={isLoggingOut ? 'Oturum kapatılıyor' : 'Oturumu Kapat'}
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>

    </header>
  );
};

