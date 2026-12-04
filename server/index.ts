import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import cors from 'cors';

import { ApiSessionManager, createAuthRouter, requireApiAuth } from './auth.js';
import { initDatabase } from './db/schema.js';
import { photosRouter } from './routes/photos.js';
import { storageRouter } from './routes/storage.js';
import { sitesRouter } from './routes/sites.js';

// Initialize SQLite Schema
initDatabase();

const app = express();

const PORT = parseInt(process.env.PORT || '3001', 10);
const apiUsername = process.env.API_USERNAME?.trim();
const apiPassword = process.env.API_PASSWORD;
const apiSessions =
  apiUsername && apiPassword ? new ApiSessionManager(apiUsername, apiPassword) : null;
const corsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (process.env.NODE_ENV === 'production' && !apiSessions) {
  throw new Error('API_USERNAME and API_PASSWORD must be configured before production startup.');
}
if (process.env.NODE_ENV === 'production' && corsOrigins.length === 0) {
  throw new Error('CORS_ORIGINS must be configured before production startup.');
}
if (!apiSessions) {
  console.warn('[Auth] API_USERNAME/API_PASSWORD tidak diatur; endpoint API akan menolak akses.');
}
if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

// Middlewares
const allowedOrigins = new Set(
  corsOrigins.length > 0
    ? corsOrigins
    : ['http://localhost:5173', 'https://localhost', 'capacitor://localhost']
);
app.use(
  cors({
    origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ limit: '2mb', extended: true }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});
app.use('/api/auth', createAuthRouter(apiSessions));
app.use('/api', requireApiAuth(apiSessions));

// API Routes
app.use('/api/photos', photosRouter);
app.use('/api/storage', storageRouter);
app.use('/api/sites', sitesRouter);

// Serve frontend dist if available (production mode)
const distPath = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distPath)) {
  console.log(`[Server] Menyajikan UI frontend dari: ${distPath}`);
  app.use(express.static(distPath));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api/')) {
      return res.sendFile(path.join(distPath, 'index.html'));
    }
    next();
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`=======================================================`);
  console.log(`🚀 FTTH Photo QC Server berjalan di: http://0.0.0.0:${PORT}`);
  console.log(`💾 Penyimpanan foto aktif`);
  console.log(`=======================================================`);
});
