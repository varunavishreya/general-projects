import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  handleDiagnose,
  handleDistricts,
  handleInspectPhoto,
  handleWeather,
} from './lib/serverHandlers';
import { buildSitemapXml } from './api/sitemap';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/sitemap.xml', (req, res) => {
    const host = req.headers.host || `localhost:${PORT}`;
    const proto = req.protocol || 'http';
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(buildSitemapXml(`${proto}://${host}`));
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, runtime: 'express-local' });
  });

  app.get('/api/districts', async (req, res) => {
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const pincode = typeof req.query.pincode === 'string' ? req.query.pincode : undefined;
    const result = await handleDistricts({ state, pincode });
    res.status(result.status).json(result.body);
  });

  app.get('/api/weather', async (req, res) => {
    const location = typeof req.query.location === 'string' ? req.query.location : undefined;
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const result = await handleWeather({ location, state });
    res.status(result.status).json(result.body);
  });

  app.post('/api/inspect-photo', async (req, res) => {
    const result = await handleInspectPhoto(req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/diagnose', async (req, res) => {
    const result = await handleDiagnose(req.body);
    res.status(result.status).json(result.body);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GuardTheFarm server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
