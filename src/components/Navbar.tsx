import React from 'react';
import { ArrowLeft, Bell, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { groupNotificationsForDisplay } from '../utils/notificationDisplay';
import { SCHOOL_LEVEL_LABELS, type SchoolLevel } from '../utils/schoolLevelScope';

const SCHOOL_NAMES: Record<SchoolLevel, string> = {
  MIDDLE_SCHOOL: 'Özel Başakşehir Tarhan Ortaokulu',
  HIGH_SCHOOL: 'Özel Başakşehir Tarhan Anadolu Lisesi',
};

interface NavbarProps {
  activeTab: string;
  onBack: () => void;
  onOpenNotifications: () => void;
  schoolPortal?: {levels: SchoolLevel[]; level: SchoolLevel | null; busy: boolean; unreadCount?: number; onChange: (level: SchoolLevel) => void};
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
  const currentSchool = scopedPortal?.level && scopedPortal.levels.includes(scopedPortal.level)
    ? scopedPortal.level : null;
  const canSwitchSchool = scopedPortal?.levels.includes('MIDDLE_SCHOOL') && scopedPortal.levels.includes('HIGH_SCHOOL');
  const unreadNotifs = scopedPortal ? scopedPortal.unreadCount ?? 0 : groupNotificationsForDisplay(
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
        <div className={scopedPortal ? "tarhan-nav-grid tarhan-nav-grid-school" : "tarhan-nav-grid"}>
          <div className="tarhan-brand">
            <img
              src="/images/tarhan-logo-384.webp"
              alt="Özel Tarhan Koleji 1959"
              className="w-10 h-10 sm:w-11 sm:h-11 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="tarhan-brand-name">Tarhan360</span>
                {currentSchool && <span className="tarhan-school-context">{SCHOOL_LEVEL_LABELS[currentSchool]} Öğretmen Portalı</span>}
              </div>
              {canSwitchSchool && scopedPortal ? (
                <span className="mobile-choice">
                <select className="tarhan-school-select" aria-label="Okul kademesi"
                  value={currentSchool ?? ''} title={currentSchool ? SCHOOL_NAMES[currentSchool] : 'Okul doğrulanıyor'}
                  disabled={scopedPortal.busy || !currentSchool}
                  onChange={event => {
                    const next = scopedPortal.levels.find(level => level === event.target.value);
                    if (!scopedPortal.busy && currentSchool && next && next !== currentSchool) scopedPortal.onChange(next);
                  }}>
                  {!currentSchool && <option value="" disabled>Okul doğrulanıyor…</option>}
                  {scopedPortal.levels.map(level => <option key={level} value={level}>{SCHOOL_NAMES[level]}</option>)}
                </select>
                <span aria-hidden="true">{currentSchool ? SCHOOL_NAMES[currentSchool] : 'Okul doğrulanıyor…'}</span>
                </span>
              ) : currentSchool ? (
                <p className="tarhan-school-name" title={SCHOOL_NAMES[currentSchool]}>{SCHOOL_NAMES[currentSchool]}</p>
              ) : (
                <p className="tarhan-brand-subtitle">Başakşehir Tarhan Koleji · {portalLabelMap[currentUser.role]}</p>
              )}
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

            {(!scopedPortal || (currentSchool && scopedPortal.unreadCount !== undefined)) && <button
              onClick={onOpenNotifications}
              disabled={scopedPortal?.busy}
              className="tarhan-action relative p-2 rounded-lg transition-colors"
              title="Bildirimler"
              aria-label="Bildirimler"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifs > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {unreadNotifs > 99 ? '99+' : unreadNotifs}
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

