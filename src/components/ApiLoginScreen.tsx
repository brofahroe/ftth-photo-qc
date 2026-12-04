import React, { useState } from 'react';
import { LockKeyhole } from 'lucide-react';

interface ApiLoginScreenProps {
  error?: string;
  onLogin: (username: string, password: string) => Promise<void>;
  onContinueOffline: () => void;
}

export const ApiLoginScreen: React.FC<ApiLoginScreenProps> = ({
  error,
  onLogin,
  onContinueOffline,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setFormError('');
    try {
      await onLogin(username, password);
    } catch (loginError) {
      setFormError(loginError instanceof Error ? loginError.message : String(loginError));
    } finally {
      setSubmitting(false);
      setPassword('');
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-8">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-5 rounded-2xl border border-white/10 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
            <LockKeyhole className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Login Photo QC</h1>
            <p className="text-sm text-slate-500">Masuk untuk mengakses penyimpanan cloud.</p>
          </div>
        </div>

        {(error || formError) && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError || error}
          </p>
        )}

        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
          Username
          <input
            autoComplete="username"
            autoCapitalize="none"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
          />
        </label>

        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
          Kata sandi
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white transition hover:bg-blue-600 disabled:cursor-wait disabled:opacity-60"
        >
          {submitting ? 'Memeriksa...' : 'Masuk'}
        </button>

        <button
          type="button"
          onClick={onContinueOffline}
          className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Lanjutkan tanpa cloud
        </button>
        <p className="text-center text-xs text-slate-500">
          Sesi berakhir otomatis setelah 12 jam.
        </p>
      </form>
    </main>
  );
};
