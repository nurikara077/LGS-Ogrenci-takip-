import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import '../index.css';
import {StudentDashboard} from '../components/student/StudentDashboard';

const navigationLabels: Record<string, string> = {
  'student-all-tasks': 'Ödevlerim',
  'student-weekly': 'Haftalık Programım',
  'student-resources': 'Kaynaklarım',
  'student-performance': 'Performansım',
};

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Öğrenci paneli önizleme kök elemanı bulunamadı.');
}

createRoot(rootElement).render(
  <StrictMode>
    <div className="tarhan-app-shell tarhan-panel min-h-screen px-4 sm:px-8 lg:px-10">
      <main className="tarhan-main">
        <p className="mx-auto max-w-[1200px] pt-5 text-center text-xs font-semibold text-slate-500">
          Yerel tasarım önizlemesi · Tüm bilgiler örnektir, gerçek hesaba veya veritabanına bağlı değildir.
        </p>
        <StudentDashboard
          onNavigateTab={(tab) => {
            const status = document.getElementById('preview-navigation-status');
            if (status) status.textContent = `${navigationLabels[tab] || 'Sayfa'} bağlantısı önizleme modunda çalışıyor.`;
          }}
        />
        <p id="preview-navigation-status" className="sr-only" role="status" aria-live="polite" />
      </main>
    </div>
  </StrictMode>,
);
