import express from 'express';
import path from 'path';
import 'dotenv/config';
import { createServer as createViteServer } from 'vite';
import healthHandler from './api/health';
import authHandler from './api/auth';
import dbHealthHandler from './api/db-health';
import dataHandler from './api/data';

async function startServer() {
  const app = express();
  const PORT = Number.parseInt(process.env.PORT || '3000', 10);

  // JSON Body Parser
  app.use(express.json());

  // Health check
  app.all('/api/health', (req, res) => {
    healthHandler(req, res);
  });

  // Read-only Supabase connectivity check.
  app.get('/api/db-health', async (req, res) => {
    try {
      await dbHealthHandler(req, res);
    } catch (err) {
      console.error('API /api/db-health unhandled error:', err);
      if (!res.headersSent) {
        res.status(503).json({ success: false, error: 'Veritabanı bağlantısı doğrulanamadı.' });
      }
    }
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

  // Supabase data API route
  app.all('/api/data', async (req, res) => {
    try {
      await dataHandler(req, res);
    } catch (err) {
      console.error('API /api/data unhandled error:', err);
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: 'Veri sunucusu hatası.' });
      }
    }
  });

  // API routes must never fall through to the SPA HTML shell.  A JSON response
  // makes a missing route/deployment configuration actionable for the client.
  app.use('/api', (req, res) => {
    res.status(404).json({success: false, error: `API endpoint bulunamadı: ${req.originalUrl}`});
  });

  // Express otherwise renders malformed JSON bodies as an HTML error document.
  app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (error instanceof SyntaxError && 'body' in error) {
      return res.status(400).json({success: false, error: 'İstek gövdesi geçerli JSON değil.'});
    }
    next(error);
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

  app.listen(PORT, process.env.HOST || '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
