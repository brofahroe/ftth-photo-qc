import { PhotoRecord, QcDocument } from '../types';
import { getApiBaseUrl, shouldRequireApiLogin } from './serverUrl';
import { getApiToken, notifyApiAuthRequired } from './apiAuth';

export type StorageProvider = 'local' | 'nextcloud' | 'google_drive' | 'webdav';

export interface StorageProviderStatus {
  id: StorageProvider;
  name: string;
  configured: boolean;
  active: boolean;
}

export interface StorageStatus {
  activeProvider: StorageProvider;
  providers: StorageProviderStatus[];
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getApiToken();
  if (shouldRequireApiLogin() && !token) {
    throw new Error('Login API diperlukan untuk menggunakan penyimpanan cloud.');
  }
  const headers = new Headers(init?.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${getApiBaseUrl()}${path}`, { ...init, headers });
  if (response.status === 401) notifyApiAuthRequired();
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    message?: string;
  };
  if (!response.ok) {
    throw new Error(data.error || data.message || `HTTP ${response.status}`);
  }
  return data;
}

export function getStorageStatus(): Promise<StorageStatus> {
  return requestJson<StorageStatus>('/api/storage/status', { cache: 'no-store' });
}

export function setStorageProvider(provider: StorageProvider): Promise<{ success: boolean }> {
  return requestJson<{ success: boolean }>('/api/storage/provider', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider }),
  });
}

export function testStorageProvider(
  provider: StorageProvider
): Promise<{ success: boolean; message: string }> {
  return requestJson<{ success: boolean; message: string }>('/api/storage/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider }),
  });
}

export async function savePhotoToStorage(params: {
  document: QcDocument;
  record: PhotoRecord;
  pageId?: string;
  slotIndex?: number;
}): Promise<void> {
  const formData = new FormData();
  formData.append('id', params.record.id);
  formData.append('documentId', params.document.id);
  formData.append('documentTitle', params.document.title);
  formData.append('documentHeader', JSON.stringify(params.document.header));
  if (params.pageId) formData.append('pageId', params.pageId);
  if (params.slotIndex !== undefined) formData.append('slotIndex', String(params.slotIndex));
  formData.append('renderedImage', params.record.renderedBlob, `rendered_${params.record.id}.jpg`);
  const response = await requestJson<{ success: boolean; message?: string }>('/api/photos/upload', {
    method: 'POST',
    body: formData,
  });
  if (!response.success) throw new Error(response.message || 'Foto gagal disimpan.');
}

export async function deleteStoredPhoto(photoId: string): Promise<void> {
  await requestJson(`/api/photos/${encodeURIComponent(photoId)}`, { method: 'DELETE' });
}

export async function savePdfToStorage(params: {
  document: QcDocument;
  blob: Blob;
  fileName: string;
}): Promise<{ message: string }> {
  const formData = new FormData();
  formData.append('documentId', params.document.id);
  formData.append('documentTitle', params.document.title);
  formData.append('documentHeader', JSON.stringify(params.document.header));
  formData.append('pdfFile', params.blob, params.fileName);
  return requestJson<{ success: boolean; message: string }>('/api/storage/upload-pdf', {
    method: 'POST',
    body: formData,
  });
}
