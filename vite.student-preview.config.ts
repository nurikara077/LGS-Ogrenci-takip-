import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      {
        find: '../../context/AppContext',
        replacement: path.resolve(__dirname, 'src/dev/studentDashboardPreviewContext.ts'),
      },
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    fs: {
      strict: true,
    },
  },
});
