import { Capacitor } from '@capacitor/core';

export function getApiBaseUrl(): string {
  const configuredUrl = (import.meta.env.VITE_SERVER_URL || import.meta.env.VITE_API_URL)?.trim();
  if (configuredUrl) return configuredUrl.replace(/\/+$/, '');

  if (Capacitor.isNativePlatform()) {
    throw new Error(
      'URL backend belum dikonfigurasi untuk Android. Atur VITE_SERVER_URL dan build ulang APK.'
    );
  }

  return window.location.port === '5173'
    ? `http://${window.location.hostname}:3001`
    : '';
}

export function shouldRequireApiLogin(): boolean {
  const configuredUrl = (import.meta.env.VITE_SERVER_URL || import.meta.env.VITE_API_URL)?.trim();
  if (configuredUrl || import.meta.env.VITE_API_AUTH_ENABLED === 'true') return true;
  return !Capacitor.isNativePlatform() && window.location.port === '5173';
}

export function getSocketBaseUrl(): string {
  return getApiBaseUrl() || window.location.origin;
}
