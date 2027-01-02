import {useModalKeyboard} from '../../hooks/useModalKeyboard';
import React from 'react';
import { useApp } from '../../context/AppContext';
import { X, Bell } from 'lucide-react';
import {groupNotificationsForDisplay} from '../../utils/notificationDisplay';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({ isOpen, onClose }) => {
  const { notifications, currentUser, markNotificationsAsRead } = useApp();

  const dialog=useModalKeyboard<HTMLDivElement>(isOpen,onClose);
  if (!isOpen) return null;

  const myNotifications = notifications.filter((n) => n.userId === currentUser.id);
  const notificationGroups = groupNotificationsForDisplay(myNotifications);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Bildirimler" tabIndex={-1} className="modal-readable bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 max-h-[85vh] flex flex-col">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Bildirimler</h3>
              <p className="text-[0.6875rem] text-slate-500">{notificationGroups.length} bildirim</p>
            </div>
          </div>
          <button aria-label="Bildirimleri kapat" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
          {notificationGroups.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Henüz yeni bir bildiriminiz bulunmuyor.
            </div>
          ) : (
            notificationGroups.map(({items, latest: notif}) => (
              <button type="button"
                key={notif.id}
                onClick={() => void markNotificationsAsRead(items
                  .filter((item) => !item.isRead)
                  .map((item) => item.id))}
                className={`block w-full text-left p-4 transition-colors cursor-pointer text-xs ${
                  items.every((item) => item.isRead) ? 'bg-white hover:bg-slate-50 opacity-75' : 'bg-blue-50/50 hover:bg-blue-50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="font-bold text-slate-900">{notif.title}</span>
                  {items.length > 1 && (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[0.625rem] font-semibold text-slate-600">
                      {items.length} tekrar
                    </span>
                  )}
                  {items.some((item) => !item.isRead) && (
                    <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" />
                  )}
                </div>
                <p className="text-slate-600 mt-1">{notif.message}</p>
                <div className="text-[0.625rem] text-slate-400 mt-2">
                  {new Date(notif.createdAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="p-3 border-t border-slate-100 bg-slate-50 text-center">
          <button
            onClick={onClose}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
