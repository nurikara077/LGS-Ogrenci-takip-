import {readFileSync} from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(),{
      // App is requested on every startup. Fetch it alongside the React entry,
      // but leave execution and the retry UI to main.tsx.
      name: 'preload-startup-app',
      apply: 'build',
      transformIndexHtml(_, ctx) {
        const app = Object.values(ctx.bundle ?? {}).find(chunk =>
          chunk.type === 'chunk' && chunk.isDynamicEntry &&
          chunk.moduleIds.some(id => id.replaceAll('\\', '/').endsWith('/src/App.tsx')));
        if (app?.type !== 'chunk') return [];
        const css = [...(app.viteMetadata?.importedCss ?? [])];
        return [
          {tag: 'link', attrs: {rel: 'modulepreload', crossorigin: true, href: '/' + app.fileName}},
          ...css.map(file => ({tag: 'link', attrs: {rel: 'preload', as: 'style', crossorigin: true, href: '/' + file}})),
        ];
      },
    },{
      name:'local-yks-ocr',apply:'build',
      generateBundle(){
        for(const asset of ['tesseract.js/dist/worker.min.js','tesseract.js/dist/worker.min.js.LICENSE.txt','tesseract.js-core/tesseract-core-lstm.wasm.js','@tesseract.js-data/tur/4.0.0_best_int/tur.traineddata.gz']){
          this.emitFile({type:'asset',fileName:'ocr/'+path.basename(asset),source:readFileSync(path.resolve('node_modules',asset))});
        }
      }
    }],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
