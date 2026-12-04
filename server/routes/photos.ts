import { Router, Request, Response } from 'express';
import multer from 'multer';
import { db } from '../db/schema.js';
import {
  buildStorageFolders,
  deleteStorageFile,
  getDefaultStorageProvider,
  getStorageProviderInfo,
  parseStorageProvider,
  saveStorageFile,
  StorageProvider,
} from '../services/storage.js';

export const photosRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 },
});

function getActiveProvider(): StorageProvider {
  const saved = db.prepare(
    'SELECT setting_value FROM storage_settings WHERE setting_key = ?'
  ).get('provider') as { setting_value: string } | undefined;
  return parseStorageProvider(saved?.setting_value) || getDefaultStorageProvider();
}

photosRouter.post(
  '/upload',
  upload.fields([
    { name: 'renderedImage', maxCount: 1 },
    { name: 'rawImage', maxCount: 1 },
  ]),
  async (req: Request, res: Response) => {
    try {
      const files = Array.isArray(req.files) ? undefined : req.files;
      const renderedFile = files?.renderedImage?.[0];
      if (!renderedFile) {
        return res.status(400).json({ error: 'Rendered image file is required.' });
      }

      const photoId =
        typeof req.body.id === 'string' && req.body.id
          ? req.body.id
          : `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const documentId = typeof req.body.documentId === 'string' ? req.body.documentId : '';
      if (!documentId) return res.status(400).json({ error: 'documentId is required.' });

      let documentHeader: Record<string, unknown> = {};
      if (typeof req.body.documentHeader === 'string') {
        const parsed = JSON.parse(req.body.documentHeader);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return res.status(400).json({ error: 'documentHeader is invalid.' });
        }
        documentHeader = parsed as Record<string, unknown>;
      }
      const documentTitle =
        typeof req.body.documentTitle === 'string' && req.body.documentTitle.trim()
          ? req.body.documentTitle.trim()
          : 'Dokumen';

      const provider = getActiveProvider();
      const storagePath = await saveStorageFile({
        provider,
        folderNames: [...buildStorageFolders(documentHeader, documentTitle), 'photos'],
        fileName: `rendered_${photoId}.jpg`,
        content: renderedFile.buffer,
        contentType: renderedFile.mimetype || 'image/jpeg',
      });
      const now = Date.now();
      db.prepare(`
        INSERT INTO stored_files (id, provider, storage_path, file_name, document_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          provider = excluded.provider,
          storage_path = excluded.storage_path,
          file_name = excluded.file_name,
          document_id = excluded.document_id,
          created_at = excluded.created_at
      `).run(photoId, provider, storagePath, `rendered_${photoId}.jpg`, documentId, now);

      res.status(201).json({
        success: true,
        id: photoId,
        provider,
        storagePath,
        message: `Foto berhasil disimpan ke ${getStorageProviderInfo().find((item) => item.id === provider)?.name}.`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[Storage] Gagal menyimpan foto:', error);
      res.status(502).json({ error: message });
    }
  }
);

photosRouter.delete('/:id', async (req: Request, res: Response) => {
  const id = req.params.id;
  if (typeof id !== 'string') return res.status(400).json({ error: 'Invalid photo ID.' });

  try {
    const storedFile = db.prepare(
      'SELECT provider, storage_path FROM stored_files WHERE id = ?'
    ).get(id) as { provider: string; storage_path: string } | undefined;
    if (!storedFile) return res.json({ success: true, id });

    const provider = parseStorageProvider(storedFile.provider);
    if (!provider) {
      throw new Error(`Penyedia penyimpanan "${storedFile.provider}" tidak dikenal.`);
    }
    await deleteStorageFile(provider, storedFile.storage_path);
    db.prepare('DELETE FROM stored_files WHERE id = ?').run(id);
    res.json({ success: true, id });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[Storage] Gagal menghapus foto ${id}:`, error);
    res.status(502).json({ error: message });
  }
});
