import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import cors from 'cors';

import { initDatabase } from './db/schema.js';
import { photosRouter } from './routes/photos.js';
import { storageRouter } from './routes/storage.js';
import { sitesRouter } from './routes/sites.js';

// Initialize SQLite Schema
initDatabase();

const app = express();

const PORT = parseInt(process.env.PORT || '3001', 10);

// Middlewares
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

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
