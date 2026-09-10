import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import authHandler from './api/auth';
import sheetsHandler from './api/sheets';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON Body Parser
  app.use(express.json());

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Authentication API Route
  app.all('/api/auth', async (req, res) => {
    try {
      await authHandler(req, res);
    } catch (err) {
      console.error('API /api/auth unhandled error:', err);
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: 'Kimlik doğrulama sunucu hatası.' });
      }
    }
  });

  // Google Sheets Proxy API Route
  app.all('/api/sheets', async (req, res) => {
    try {
      await sheetsHandler(req, res);
    } catch (err) {
      console.error('API /api/sheets unhandled error:', err);
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: 'Google Sheets proxy sunucu hatası.' });
      }
    }
  });

  // Vite middleware in development; Static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
