import {existsSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {expect, test} from 'vitest';

const chrome = process.env.CHROME_PATH ?? (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome');

test.skipIf(!existsSync(chrome) && !process.env.GITHUB_ACTIONS)(
  '213 failed panel waits for user input, returns home and retries in place', async () => {
    const bundle = await build({
      stdin: {loader: 'tsx', resolveDir: process.cwd(), contents: `
        import React from 'react';
        import {createRoot} from 'react-dom/client';
        import {lazyPanel, PanelRecovery} from './src/components/common/PanelRecovery';
        const Screen = lazyPanel(() => import('/screen.js'));
        function App() {
          const [open, setOpen] = React.useState(false);
          return open ? <PanelRecovery onHome={() => setOpen(false)}>
            <React.Suspense fallback="Bekle"><Screen /></React.Suspense>
          </PanelRecovery> : <button onClick={() => setOpen(true)}>Aç</button>;
        }
        createRoot(document.querySelector('main')).render(<App />);
      `},
      external: ['/screen.js'], bundle: true, write: false, format: 'esm',
    });
    const browser = await chromium.launch({executablePath: chrome});
    try {
      const page = await browser.newPage({viewport: {width: 320, height: 640}});
      page.setDefaultTimeout(6000);
      let documents = 0, attempts = 0;
      await page.route('**/*', route => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/screen.js') {
          if (++attempts <= 2) return route.abort();
          return route.fulfill({contentType: 'text/javascript', body: 'export default () => "Rapor açıldı"'});
        }
        if (path === '/app.js') return route.fulfill({contentType: 'text/javascript', body: bundle.outputFiles[0].text});
        if (path !== '/') return route.abort();
        documents++;
        return route.fulfill({contentType: 'text/html', body: '<meta charset="utf-8"><main></main><script type="module" src="/app.js"></script>'});
      });
      await page.goto('http://localhost/');
      const click = (name: string) => page.getByRole('button', {name, exact:true}).click();
      await click('Aç');
      await page.getByRole('alert').waitFor();
      expect(attempts).toBe(1);
      await click('Ana menüye dön');
      await click('Aç');
      await page.getByRole('alert').waitFor();
      expect(attempts).toBe(2);
      await click('Tekrar dene');
      await page.getByText('Rapor açıldı').waitFor();
      expect(attempts).toBe(3);
      expect(documents).toBe(1);
    } finally {
      await browser.close();
    }
  }, 45000);
