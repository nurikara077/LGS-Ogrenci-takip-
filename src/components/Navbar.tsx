import React, { useEffect, useRef, useState } from 'react';
import { Bell, House, LogOut, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { groupNotificationsForDisplay } from '../utils/notificationDisplay';
import { QuickSwitchModal } from './common/QuickSwitchModal';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenNotifications: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, setActiveTab, onOpenNotifications }) => {
  const { currentUser, logout, notifications } = useApp();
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
    <header ref={navRef} className="tarhan-nav sticky top-0 z-40">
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

          {!isHomeTab && (
            <nav className="tarhan-desktop-links" aria-label="Sayfa gezinme">
              <button
                onClick={() => setActiveTab(homeTab)}
                className="tarhan-nav-link px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5"
                aria-label="Ana Sayfa"
              >
                <House className="w-4 h-4" />
                Ana Sayfa
              </button>
            </nav>
          )}

          <div className="tarhan-nav-actions">
            {currentUser.role === 'INSTITUTE_ADMIN' && (
              <button
                onClick={() => setIsQuickMenuOpen(true)}
                className="tarhan-quick-menu"
                title="Hızlı Menü - Öğrenci Seçimi"
                aria-label="Hızlı Menü"
              >
                <Sparkles className="w-4 h-4" />
                <span className="hidden sm:inline">Hızlı Menü</span>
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

        {!isHomeTab && (
          <nav className="tarhan-mobile-tabs" aria-label="Sayfa gezinme">
            <button
              onClick={() => setActiveTab(homeTab)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium shrink-0"
              aria-label="Ana Sayfa"
            >
              Ana Sayfa
            </button>
          </nav>
        )}
      </div>

      {currentUser.role === 'INSTITUTE_ADMIN' && (
        <QuickSwitchModal
          isOpen={isQuickMenuOpen}
          onClose={() => setIsQuickMenuOpen(false)}
        />
      )}
    </header>
  );
};
