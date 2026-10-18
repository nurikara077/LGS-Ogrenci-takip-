import React from 'react';
import {createRoot} from 'react-dom/client';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  LogOut,
  TrendingUp,
} from 'lucide-react';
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
              <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                2
              </span>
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

function ProgressCard({
  title,
  badge,
  badgeClass,
  value,
  total,
  unit,
  note,
  barClass,
  percent,
}: {
  title: string;
  badge: string;
  badgeClass: string;
  value: number;
  total: number;
  unit: string;
  note: string;
  barClass: string;
  percent: number;
}) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{title}</span>
        <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${badgeClass}`}>{badge}</span>
      </div>
      <div className="flex items-baseline justify-between">
        <div className="text-2xl font-bold text-slate-900">
          {value} <span className="text-sm font-medium text-slate-400">/ {total} {unit}</span>
        </div>
        <div className="text-xs text-slate-500 font-medium">{note}</div>
      </div>
      <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${barClass}`} style={{width: `${percent}%`}} />
      </div>
    </div>
  );
}

function App() {
  return (
    <div className="tarhan-app-shell tarhan-panel min-h-screen flex flex-col font-sans antialiased selection:bg-blue-100 selection:text-blue-900">
      <PreviewNavbar />
      <main className="tarhan-main flex-1 space-y-6">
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
              description: 'Bugünün görevlerini gör ve çalışma kaydını gir.',
              Icon: CheckCircle2,
              featured: true,
              badge: {label: 'Bugün', tone: 'navy'},
              progress: 0,
              cta: 'Görevlerime git',
            },
            {tab:'student-weekly',title:'Haftalık Programım',description:'Bu haftanın çalışma planını gör.',Icon:Calendar,badge:{label:'Bu hafta',tone:'navy'}},
            {tab:'student-overdue',title:'Geciken Ödevler',detail:'2 ödev tamamlanmayı bekliyor',description:'Geciken çalışmalarını tamamla.',Icon:AlertCircle,tone:'red',badge:{label:'2 geciken',tone:'red'}},
            {tab:'student-resources',title:'Kaynaklarım',detail:'25 atanmış kitap',description:'Sayfa ilerlemeni takip et.',Icon:BookOpen,tone:'green',badge:{label:'25 kitap',tone:'green'}},
            {tab:'student-performance',title:'Performansım',detail:'18/25 görev tamamlandı',description:'Çalışma ve başarı durumunu incele.',Icon:TrendingUp,tone:'purple',badge:{label:'%72',tone:'purple'}},
          ]}
        />

        <div className="tarhan-home-section-heading">
          <h2>Bugünkü özet</h2>
          <p>18 Ekim 2026 Cumartesi · 1 görev</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ProgressCard
            title="Bugünkü Soru Hedefin"
            badge="%0"
            badgeClass="bg-emerald-50 text-emerald-700 border-emerald-200"
            value={0}
            total={40}
            unit="Soru"
            note="40 soru kaldı"
            barClass="bg-emerald-500"
            percent={0}
          />
          <ProgressCard
            title="Bugünkü Çalışma Süren"
            badge="0 Dakika"
            badgeClass="bg-indigo-50 text-indigo-700 border-indigo-200"
            value={0}
            total={60}
            unit="Dk"
            note="Hedef çalışma süresi"
            barClass="bg-indigo-500"
            percent={0}
          />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900 text-base">Bugünün Görev Listesi</h2>
              <p className="text-xs text-slate-500 mt-0.5">18 Ekim 2026 Cumartesi</p>
            </div>
            <button type="button" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1">
              Tüm Haftayı Gör <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 transition-colors">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                <span className="text-xs font-bold text-slate-800">Fen Bilimleri</span>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs text-slate-600 font-medium">Bilfen Yayınları</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-amber-50 text-amber-700 border-amber-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Devam Ediyor
                </span>
              </div>
              <h3 className="font-bold text-slate-900 text-base">8. Sınıf Fen Bilimleri Soru Bankası</h3>
              <div className="text-xs text-slate-600 flex items-center gap-1.5 font-medium">
                <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                <span>Sayfa 12 - 18 arasını çöz</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg font-semibold">Hedef: 20 Soru</span>
                <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg font-semibold">Süre: 30 dk</span>
              </div>
            </div>
            <button type="button" className="tarhan-button tarhan-button-primary w-full sm:w-auto">
              <CheckCircle2 className="w-4 h-4" />
              Ödevlerime Git
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-emerald-600" />
              <h2 className="font-bold text-slate-900 text-base">Kaynak Kitap İlerlemen</h2>
            </div>
            <button type="button" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1">
              Sayfa Matrisini Gör <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {publisher: 'Bilfen Yayınları', title: '8. Sınıf Fen Bilimleri Soru Bankası', percent: 62, done: 74, total: 120},
              {publisher: 'Mozaik Yayınları', title: '8. Sınıf Matematik Soru Bankası', percent: 28, done: 42, total: 150},
            ].map((book) => (
              <div key={book.title} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-xs line-clamp-1">{book.publisher}</span>
                  <span className="text-xs font-bold text-emerald-700">%{book.percent}</span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-1">{book.title}</p>
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div className="bg-emerald-500 h-full rounded-full" style={{width: `${book.percent}%`}} />
                </div>
                <div className="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>{book.done} / {book.total} tekil sayfa çözüldü</span>
                  <span className="text-emerald-600 font-semibold">Devam Et</span>
                </div>
              </div>
            ))}
          </div>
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

