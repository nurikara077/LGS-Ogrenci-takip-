import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {clearLegacyPreAuthDirectory} from './utils/preAuthQuickMenu';
import {cancelStartupSession, startSessionCheck} from './utils/startupSession';
import './index.css';

clearLegacyPreAuthDirectory();
startSessionCheck(window);

// Keep the HTML opening screen visible until the application bundle is ready.
void import('./App.tsx').then(({default: App}) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}).catch((error: unknown) => {
  cancelStartupSession();
  console.error('Platform startup failed', error);
  const message = document.getElementById('startup-message');
  const retry = document.getElementById('startup-retry');
  if (message) message.textContent = 'Platform yüklenemedi. İnternet bağlantınızı kontrol edip yeniden deneyiniz.';
  if (retry) retry.hidden = false;
});
