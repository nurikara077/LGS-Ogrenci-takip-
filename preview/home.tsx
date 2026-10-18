import React from 'react';
import {createRoot} from 'react-dom/client';
import {Bell, BookOpen, Calendar, CheckCircle2, LogOut, TrendingUp} from 'lucide-react';
import '../src/index.css';
import {HomeTileGrid} from '../src/components/common/HomeTileGrid';

function PreviewNavbar() {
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
              <span className="tarhan-brand-name">Tarhan360</span>
              <p className="tarhan-brand-subtitle">Başakşehir Tarhan Koleji · Öğrenci Portalı</p>
            </div>
          </div>
          <div aria-hidden="true" />
          <div className="tarhan-nav-actions justify-self-end">
            <button type="button" className="tarhan-action relative p-2 rounded-lg" aria-label="Bildirimler">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">2</span>
            </button>
            <div className="flex items-center gap-2.5">
              <div className="tarhan-profile">
                <div className="tarhan-user-name">eren kara</div>
                <span className="tarhan-user-role">Öğrenci</span>
              </div>
              <button type="button" className="tarhan-action p-2 rounded-lg" aria-label="Oturumu Kapat">
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

function App() {
  return (
    <div className="tarhan-app-shell tarhan-panel min-h-screen flex flex-col font-sans antialiased selection:bg-blue-100 selection:text-blue-900">
      <PreviewNavbar />
      <main className="tarhan-main flex-1 space-y-6" data-active-tab="student-dashboard">
        <div className="tarhan-home-screen space-y-6">
          <HomeTileGrid
          eyebrow="Öğrenci Portalı"
          title="Merhaba, Eren"
          subtitle="18 Ekim 2026 Cumartesi"
          aside={
            <>
              <span className="tarhan-home-chip"><strong>1</strong> bugünkü görev</span>
              <span className="tarhan-home-chip"><strong>0/1</strong> tamamlandı</span>
              <span className="tarhan-home-chip is-warning"><strong>2</strong> geciken ödev</span>
            </>
          }
          onNavigate={(tab) => console.log('navigate', tab)}
          items={[
            {
              tab: 'student-tasks',
              title: 'Ödevlerim',
              detail: '0/1 görev tamamlandı',
              Icon: CheckCircle2,
              featured: true,
              badge: {label: 'Bugün', tone: 'navy'},
              progress: 0,
              cta: 'Görevlerime git',
            },
            {tab:'student-weekly',title:'Haftalık Programım',detail:'Bu haftanın çalışma planı',Icon:Calendar,badge:{label:'Bu hafta',tone:'navy'}},
            {tab:'student-resources',title:'Kaynaklarım',detail:'25 atanmış kitap',Icon:BookOpen,tone:'green',badge:{label:'25 kitap',tone:'green'}},
            {tab:'student-performance',title:'Performansım',detail:'18/25 görev tamamlandı',Icon:TrendingUp,tone:'purple',badge:{label:'%72',tone:'purple'}},
          ]}
        />
        </div>
      </main>
      <footer className="border-t border-slate-200 bg-white py-4 mt-auto">
        <div className="tarhan-footer-inner text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <span>Başakşehir Tarhan Koleji © 2026</span>
        </div>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
