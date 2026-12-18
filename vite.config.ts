import {readFileSync} from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(),{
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
