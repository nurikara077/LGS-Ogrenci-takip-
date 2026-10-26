import React from 'react';
import { ArrowLeft, Bell, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { groupNotificationsForDisplay } from '../utils/notificationDisplay';

interface NavbarProps {
  activeTab: string;
  onBack: () => void;
  onOpenNotifications: () => void;
  onOpenTeacherPlanner?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, onBack, onOpenNotifications, onOpenTeacherPlanner }) => {
  const { currentUser, logout, notifications } = useApp();
  const homeTab = currentUser.role === 'TEACHER'
    ? 'teacher-dashboard'
    : currentUser.role === 'STUDENT'
      ? 'student-dashboard'
      : 'admin-dashboard';
  const isHomeTab = activeTab === homeTab;

  const unreadNotifs = groupNotificationsForDisplay(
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
              <p className="tarhan-brand-subtitle">Başakşehir Tarhan Koleji · {portalLabelMap[currentUser.role]}</p>
            </div>
          </div>

          <div className="tarhan-nav-actions">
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

            {currentUser.role === 'TEACHER' && onOpenTeacherPlanner && (
              <button
                type="button"
                onClick={onOpenTeacherPlanner}
                className="tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5"
                aria-label="Haftalık Plan"
                title="Haftalık Plan"
              >
                <span>Haftalık Plan</span>
              </button>
            )}

            <button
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
            </button>

            <div className="flex items-center gap-2.5">
              <div className="tarhan-profile">
                <div className="tarhan-user-name">{currentUser.fullName}</div>
                <span className="tarhan-user-role">{roleLabelMap[currentUser.role]}</span>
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
      </div>

    </header>
  );
};
