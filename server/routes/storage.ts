import { Router, Request, Response } from 'express';
import multer from 'multer';
import { db } from '../db/schema.js';
import {
  buildStorageFolders,
  getDefaultStorageProvider,
  getStorageProviderInfo,
  parseStorageProvider,
  saveStorageFile,
  StorageProvider,
  testStorageProvider,
} from '../services/storage.js';

export const storageRouter = Router();

const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
});

function getActiveProvider(): StorageProvider {
  const saved = db.prepare(
    'SELECT setting_value FROM storage_settings WHERE setting_key = ?'
  ).get('provider') as { setting_value: string } | undefined;
  return parseStorageProvider(saved?.setting_value) || getDefaultStorageProvider();
}

function parseHeader(value: unknown): Record<string, unknown> {
  if (typeof value !== 'string') return {};
  const parsed = JSON.parse(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Informasi header dokumen tidak valid.');
  }
  return parsed as Record<string, unknown>;
}

storageRouter.get('/status', (_req: Request, res: Response) => {
  try {
    const activeProvider = getActiveProvider();
    res.json({
      activeProvider,
      providers: getStorageProviderInfo().map((provider) => ({
        ...provider,
        active: provider.id === activeProvider,
      })),
    });
  } catch (error) {
    console.error('[Storage] Gagal membaca status penyimpanan:', error);
    res.status(500).json({ error: 'Gagal membaca status penyimpanan.' });
  }
});

storageRouter.post('/provider', (req: Request, res: Response) => {
  const provider = parseStorageProvider(req.body?.provider);
  if (!provider) {
    return res.status(400).json({ error: 'Penyedia penyimpanan tidak dikenal.' });
  }

  const providerInfo = getStorageProviderInfo().find((item) => item.id === provider);
  if (!providerInfo?.configured) {
    return res.status(400).json({
      error: `Konfigurasi ${providerInfo?.name || provider} belum lengkap di backend.`,
    });
  }

  try {
    db.prepare(`
      INSERT INTO storage_settings (setting_key, setting_value)
      VALUES ('provider', ?)
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value
    `).run(provider);
    res.json({ success: true, activeProvider: provider });
  } catch (error) {
    console.error('[Storage] Gagal mengganti tujuan penyimpanan:', error);
    res.status(500).json({ error: 'Gagal menyimpan tujuan penyimpanan.' });
  }
});

storageRouter.post('/test', async (req: Request, res: Response) => {
  const provider = parseStorageProvider(req.body?.provider) || getActiveProvider();
  const providerInfo = getStorageProviderInfo().find((item) => item.id === provider);
  if (!providerInfo?.configured) {
    return res.status(400).json({
      success: false,
      message: `Konfigurasi ${providerInfo?.name || provider} belum lengkap di backend.`,
    });
  }
  try {
    await testStorageProvider(provider);
    res.json({ success: true, message: `${providerInfo.name} siap digunakan.` });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[Storage] Tes ${providerInfo.name} gagal:`, error);
    res.status(502).json({ success: false, message });
  }
});

storageRouter.post(
  '/upload-pdf',
  pdfUpload.single('pdfFile'),
  async (req: Request, res: Response) => {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'File PDF tidak ditemukan.' });

    const documentId = typeof req.body.documentId === 'string' ? req.body.documentId : '';
    if (!documentId) return res.status(400).json({ error: 'documentId diperlukan.' });

    try {
      const provider = getActiveProvider();
      const title =
        typeof req.body.documentTitle === 'string' && req.body.documentTitle.trim()
          ? req.body.documentTitle.trim()
          : 'Dokumen';
      const header = parseHeader(req.body.documentHeader);
      const storagePath = await saveStorageFile({
        provider,
        folderNames: buildStorageFolders(header, title),
        fileName: file.originalname,
        content: file.buffer,
        contentType: file.mimetype || 'application/pdf',
      });
      const id = `file_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      db.prepare(`
        INSERT INTO stored_files (id, provider, storage_path, file_name, document_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, provider, storagePath, file.originalname, documentId, Date.now());

      res.json({
        success: true,
        id,
        provider,
        storagePath,
        message: `PDF berhasil disimpan ke ${getStorageProviderInfo().find((item) => item.id === provider)?.name}.`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[Storage] Gagal menyimpan PDF:', error);
      res.status(502).json({ success: false, message });
    }
  }
);
