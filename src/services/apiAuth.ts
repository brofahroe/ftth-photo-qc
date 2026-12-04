import { getApiBaseUrl } from './serverUrl';

const API_TOKEN_KEY = 'ftth-photo-qc-api-token';
export const API_AUTH_REQUIRED_EVENT = 'ftth-photo-qc:api-auth-required';

interface ApiError {
  error?: string;
}

function getToken(): string | null {
  return localStorage.getItem(API_TOKEN_KEY);
}

function clearToken(): void {
  localStorage.removeItem(API_TOKEN_KEY);
}

async function readJson(response: Response): Promise<Record<string, unknown> & ApiError> {
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown> & ApiError;
  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}`);
  }
  return data;
}

export async function loginToApi(username: string, password: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await readJson(response);
  if (typeof data.token !== 'string' || typeof data.expiresAt !== 'number') {
    throw new Error('Respons login backend tidak valid.');
  }
  localStorage.setItem(API_TOKEN_KEY, data.token);
}

export async function restoreApiSession(): Promise<boolean> {
  const token = getToken();
  if (!token) return false;

  const response = await fetch(`${getApiBaseUrl()}/api/auth/session`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (response.status === 401) {
    clearToken();
    return false;
  }

  const data = await readJson(response);
  if (data.authenticated !== true) {
    throw new Error('Status sesi backend tidak valid.');
  }
  return true;
}

export async function logoutFromApi(): Promise<void> {
  const token = getToken();
  clearToken();
  if (!token) return;

  const response = await fetch(`${getApiBaseUrl()}/api/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  await readJson(response);
}

export function getApiToken(): string | null {
  return getToken();
}

export function notifyApiAuthRequired(): void {
  clearToken();
  window.dispatchEvent(new Event(API_AUTH_REQUIRED_EVENT));
}
