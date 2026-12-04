import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Cloud, HardDrive, RefreshCw, X } from 'lucide-react';
import {
  getStorageStatus,
  setStorageProvider,
  StorageProvider,
  StorageProviderStatus,
  testStorageProvider,
} from '../services/storageApi';

interface StorageSettingsModalProps {
  onClose: () => void;
}

const providerDescriptions: Record<StorageProvider, string> = {
  local: 'File disimpan pada storage persisten server aplikasi.',
  nextcloud: 'Foto dan PDF disimpan langsung melalui WebDAV ke Nextcloud.',
  google_drive: 'Foto dan PDF disimpan langsung ke folder Google Drive yang dikonfigurasi.',
  webdav: 'Gunakan server WebDAV lain yang kompatibel.',
};

const providerEnvironment: Partial<Record<StorageProvider, string>> = {
  nextcloud: 'NEXTCLOUD_URL, NEXTCLOUD_USERNAME, NEXTCLOUD_PASSWORD',
  google_drive:
    'GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REFRESH_TOKEN',
  webdav: 'WEBDAV_URL, WEBDAV_USERNAME, WEBDAV_PASSWORD',
};

export const StorageSettingsModal: React.FC<StorageSettingsModalProps> = ({ onClose }) => {
  const [providers, setProviders] = useState<StorageProviderStatus[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<StorageProvider>('local');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const status = await getStorageStatus();
      setProviders(status.providers);
      setSelectedProvider(status.activeProvider);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Tidak dapat memeriksa konfigurasi penyimpanan.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const selectedDetails = providers.find((provider) => provider.id === selectedProvider);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setResult(null);
    try {
      await setStorageProvider(selectedProvider);
      await loadStatus();
      setResult({ success: true, message: 'Tujuan penyimpanan berhasil diubah.' });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Gagal mengganti tujuan penyimpanan.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setError(null);
    setResult(null);
    try {
      const response = await testStorageProvider(selectedProvider);
      setResult(response);
    } catch (testError) {
      setResult({
        success: false,
        message: testError instanceof Error ? testError.message : 'Tes penyimpanan gagal.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-sky-400" />
            <h3 className="text-base font-bold">Tujuan Penyimpanan</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Tutup pengaturan penyimpanan"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-6">
          {loading ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Memeriksa konfigurasi penyimpanan...
            </div>
          ) : error && providers.length === 0 ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              Server aplikasi tidak dapat dijangkau: {error}
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="storage-provider"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Simpan foto dan PDF ke
                </label>
                <select
                  id="storage-provider"
                  value={selectedProvider}
                  onChange={(event) =>
                    setSelectedProvider(event.target.value as StorageProvider)
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                >
                  {providers.map((provider) => (
                    <option
                      key={provider.id}
                      value={provider.id}
                      disabled={!provider.configured}
                    >
                      {provider.name}
                      {provider.configured ? '' : ' — belum dikonfigurasi'}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-slate-500">
                  {providerDescriptions[selectedProvider]}
                </p>
              </div>

              {selectedDetails && !selectedDetails.configured && (
                <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    Provider ini belum siap. Atur variabel berikut pada environment backend, lalu
                    restart server:
                    <code className="mt-1 block break-all font-mono text-[10px]">
                      {providerEnvironment[selectedProvider]}
                    </code>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                Data dokumen tetap berada di browser/perangkat ini. Hanya foto dan PDF yang dikirim
                ke tujuan terpilih. Sinkronisasi antarperangkat dan kolaborasi tim sudah dinonaktifkan.
                Rahasia provider disimpan di backend, bukan di browser.
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  {error}
                </div>
              )}
              {result && (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                    result.success
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {result.success ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  {result.message}
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing || loading || !selectedDetails?.configured}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  <HardDrive className="h-4 w-4 text-sky-600" />
                  {testing ? 'Menguji...' : 'Tes Koneksi'}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={
                    saving ||
                    loading ||
                    !selectedDetails?.configured ||
                    selectedDetails.active
                  }
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-sky-700 disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${saving ? 'animate-spin' : ''}`} />
                  {saving ? 'Menyimpan...' : 'Gunakan Tujuan Ini'}
                </button>
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-800 px-5 py-2 text-xs font-semibold text-white transition hover:bg-slate-900"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
