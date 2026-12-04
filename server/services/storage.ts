import { createClient, WebDAVClient } from 'webdav';
import fs from 'node:fs';
import path from 'node:path';
import { uploadsDir, ensureStorageDir } from '../storage.js';

export type StorageProvider = 'local' | 'nextcloud' | 'google_drive' | 'webdav';

interface WebDavConfig {
  url?: string;
  username?: string;
  password?: string;
  baseDir: string;
}

interface GoogleDriveConfig {
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
  folderId?: string;
}

const providerNames: Record<StorageProvider, string> = {
  local: 'Penyimpanan lokal server',
  nextcloud: 'Nextcloud',
  google_drive: 'Google Drive',
  webdav: 'WebDAV',
};

let googleAccessToken: { value: string; expiresAt: number } | null = null;

function getWebDavConfig(provider: 'nextcloud' | 'webdav'): WebDavConfig {
  if (provider === 'nextcloud') {
    const username = (process.env.NEXTCLOUD_USERNAME || process.env.NEXTCLOUD_USER)?.trim();
    const rawBaseDir = process.env.NEXTCLOUD_BASE_DIR || process.env.NEXTCLOUD_DIR || '/PhotoQC';
    const baseDir = `/${rawBaseDir.trim().replace(/^\/+|\/+$/g, '') || 'PhotoQC'}`;
    let url = process.env.NEXTCLOUD_URL?.trim().replace(/\/+$/, '');
    if (url && username && !url.includes('/remote.php/dav/files/')) {
      url = `${url}/remote.php/dav/files/${encodeURIComponent(username)}`;
    }
    return { url, username, password: process.env.NEXTCLOUD_PASSWORD?.trim(), baseDir };
  }

  const rawBaseDir = process.env.WEBDAV_BASE_DIR || '/PhotoQC';
  return {
    url: process.env.WEBDAV_URL?.trim().replace(/\/+$/, ''),
    username: process.env.WEBDAV_USERNAME?.trim(),
    password: process.env.WEBDAV_PASSWORD?.trim(),
    baseDir: `/${rawBaseDir.trim().replace(/^\/+|\/+$/g, '') || 'PhotoQC'}`,
  };
}

function getGoogleDriveConfig(): GoogleDriveConfig {
  return {
    clientId: process.env.GOOGLE_DRIVE_CLIENT_ID?.trim(),
    clientSecret: process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim(),
    refreshToken: process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim(),
    folderId: process.env.GOOGLE_DRIVE_FOLDER_ID?.trim(),
  };
}

export function getStorageProviderInfo() {
  const nextcloud = getWebDavConfig('nextcloud');
  const webdav = getWebDavConfig('webdav');
  const googleDrive = getGoogleDriveConfig();
  const configured: Record<StorageProvider, boolean> = {
    local: true,
    nextcloud: Boolean(nextcloud.url && nextcloud.username && nextcloud.password),
    google_drive: Boolean(
      googleDrive.clientId && googleDrive.clientSecret && googleDrive.refreshToken
    ),
    webdav: Boolean(webdav.url && webdav.username && webdav.password),
  };
  return (Object.keys(providerNames) as StorageProvider[]).map((id) => ({
    id,
    name: providerNames[id],
    configured: configured[id],
  }));
}

function createWebDavClient(provider: 'nextcloud' | 'webdav'): {
  client: WebDAVClient;
  baseDir: string;
} {
  const config = getWebDavConfig(provider);
  if (!config.url || !config.username || !config.password) {
    throw new Error(`Konfigurasi ${providerNames[provider]} belum lengkap di backend.`);
  }
  return {
    client: createClient(config.url, {
      username: config.username,
      password: config.password,
    }),
    baseDir: config.baseDir,
  };
}

async function ensureWebDavDir(client: WebDAVClient, remoteDir: string): Promise<void> {
  const segments = remoteDir.split('/').filter(Boolean);
  let current = '';
  for (const segment of segments) {
    current += `/${segment}`;
    if (!(await client.exists(current))) {
      try {
        await client.createDirectory(current);
      } catch (error) {
        if (!(error && typeof error === 'object' && 'status' in error && error.status === 405)) {
          throw error;
        }
      }
    }
  }
}

async function getGoogleDriveAccessToken(): Promise<string> {
  if (googleAccessToken && googleAccessToken.expiresAt > Date.now() + 30_000) {
    return googleAccessToken.value;
  }
  const config = getGoogleDriveConfig();
  if (!config.clientId || !config.clientSecret || !config.refreshToken) {
    throw new Error('Konfigurasi Google Drive belum lengkap di backend.');
  }

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const data = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Gagal mengotorisasi Google Drive.');
  }
  googleAccessToken = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  };
  return data.access_token;
}

async function googleDriveRequest(
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  const token = await getGoogleDriveAccessToken();
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Google Drive: ${response.status} ${message}`);
  }
  return response;
}

async function ensureGoogleDriveFolder(
  parentId: string,
  name: string
): Promise<string> {
  const query = new URLSearchParams({
    q: `name = '${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and '${parentId}' in parents and trashed = false`,
    fields: 'files(id,name)',
    pageSize: '10',
  });
  const listResponse = await googleDriveRequest(
    `https://www.googleapis.com/drive/v3/files?${query.toString()}`
  );
  const list = (await listResponse.json()) as {
    files?: Array<{ id: string; name: string }>;
  };
  const existing = list.files?.[0];
  if (existing) return existing.id;

  const createResponse = await googleDriveRequest(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId],
      }),
    }
  );
  const created = (await createResponse.json()) as { id?: string };
  if (!created.id) throw new Error(`Google Drive tidak mengembalikan ID folder "${name}".`);
  return created.id;
}

function safeSegment(value: string): string {
  return value.trim().replace(/[\\/:*?"<>|]+/g, '_').replace(/\.\.+/g, '_') || 'Untitled';
}

export function buildStorageFolders(
  header: Record<string, unknown> | null | undefined,
  documentTitle: string
): string[] {
  const source = header || {};
  const clusterId =
    typeof source.clusterId === 'string' ? safeSegment(source.clusterId) : 'NOCLUSTER';
  const clusterName =
    typeof source.clusterName === 'string' ? safeSegment(source.clusterName) : 'GENERAL';
  return [`${clusterId}_${clusterName}`, safeSegment(documentTitle)];
}

async function uploadToGoogleDrive(
  folderNames: string[],
  fileName: string,
  content: Buffer,
  contentType: string
): Promise<string> {
  const config = getGoogleDriveConfig();
  let parentId = config.folderId || 'root';
  for (const folderName of folderNames) {
    parentId = await ensureGoogleDriveFolder(parentId, folderName);
  }

  const query = new URLSearchParams({
    q: `name = '${fileName.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and '${parentId}' in parents and trashed = false`,
    fields: 'files(id)',
    pageSize: '10',
  });
  const existingResponse = await googleDriveRequest(
    `https://www.googleapis.com/drive/v3/files?${query.toString()}`
  );
  const existing = ((await existingResponse.json()) as {
    files?: Array<{ id: string }>;
  }).files?.[0];
  const boundary = `photoqc_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadata = JSON.stringify({ name: fileName, parents: [parentId] });
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`),
    content,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const target = existing
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=multipart&fields=id`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
  const response = await googleDriveRequest(target, {
    method: existing ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: payload,
  });
  const result = (await response.json()) as { id?: string };
  if (!result.id) throw new Error('Google Drive tidak mengembalikan ID file.');
  return result.id;
}

export async function saveStorageFile(params: {
  provider: StorageProvider;
  folderNames: string[];
  fileName: string;
  content: Buffer;
  contentType: string;
}): Promise<string> {
  const folderNames = params.folderNames.map(safeSegment);
  const fileName = safeSegment(params.fileName);

  if (params.provider === 'local') {
    const directory = path.join(uploadsDir, ...folderNames);
    ensureStorageDir(directory);
    const filePath = path.join(directory, fileName);
    fs.writeFileSync(filePath, params.content);
    return path.relative(uploadsDir, filePath);
  }

  if (params.provider === 'google_drive') {
    return uploadToGoogleDrive(folderNames, fileName, params.content, params.contentType);
  }

  const { client, baseDir } = createWebDavClient(params.provider);
  let remoteDir = baseDir;
  for (const folderName of folderNames) remoteDir = path.posix.join(remoteDir, folderName);
  await ensureWebDavDir(client, remoteDir);
  const remotePath = path.posix.join(remoteDir, fileName);
  await client.putFileContents(remotePath, params.content, { overwrite: true });
  return remotePath;
}

export async function deleteStorageFile(
  provider: StorageProvider,
  storagePath: string
): Promise<void> {
  if (provider === 'local') {
    const root = path.resolve(uploadsDir);
    const filePath = path.resolve(root, storagePath);
    if (!filePath.startsWith(`${root}${path.sep}`)) {
      throw new Error('Path penyimpanan lokal tidak valid.');
    }
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return;
  }
  if (provider === 'google_drive') {
    await googleDriveRequest(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(storagePath)}`,
      { method: 'DELETE' }
    );
    return;
  }
  const { client } = createWebDavClient(provider);
  if (await client.exists(storagePath)) await client.deleteFile(storagePath);
}

export async function testStorageProvider(provider: StorageProvider): Promise<void> {
  if (provider === 'local') {
    ensureStorageDir(uploadsDir);
    const filePath = path.join(uploadsDir, `.photoqc-storage-test-${Date.now()}`);
    fs.writeFileSync(filePath, 'ok');
    fs.unlinkSync(filePath);
    return;
  }
  if (provider === 'google_drive') {
    const token = await getGoogleDriveAccessToken();
    await googleDriveRequest('https://www.googleapis.com/drive/v3/about?fields=user', {
      headers: { Authorization: `Bearer ${token}` },
    });
    return;
  }
  const { client, baseDir } = createWebDavClient(provider);
  if (!(await client.exists(baseDir))) await ensureWebDavDir(client, baseDir);
  await client.getDirectoryContents(baseDir);
}

export function parseStorageProvider(value: unknown): StorageProvider | null {
  if (
    value === 'local' ||
    value === 'nextcloud' ||
    value === 'google_drive' ||
    value === 'webdav'
  ) {
    return value;
  }
  return null;
}

export function getDefaultStorageProvider(): StorageProvider {
  const configured = parseStorageProvider(process.env.STORAGE_PROVIDER);
  if (configured) return configured;
  const nextcloud = getWebDavConfig('nextcloud');
  return nextcloud.url && nextcloud.username && nextcloud.password ? 'nextcloud' : 'local';
}
