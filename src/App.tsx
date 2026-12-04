import React, { useEffect, useState } from 'react';
import { ApiLoginScreen } from './components/ApiLoginScreen';
import { Dashboard } from './components/Dashboard';
import { DocumentEditor } from './components/DocumentEditor';
import {
  API_AUTH_REQUIRED_EVENT,
  loginToApi,
  logoutFromApi,
  restoreApiSession,
} from './services/apiAuth';
import { shouldRequireApiLogin } from './services/serverUrl';

export const App: React.FC = () => {
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [requiresApiLogin] = useState(shouldRequireApiLogin);
  const [apiState, setApiState] = useState<'checking' | 'login' | 'authenticated' | 'local'>(
    requiresApiLogin ? 'checking' : 'local'
  );
  const [apiError, setApiError] = useState('');

  useEffect(() => {
    if (!requiresApiLogin) return;
    let active = true;
    restoreApiSession()
      .then((authenticated) => {
        if (active) setApiState(authenticated ? 'authenticated' : 'login');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setApiError(error instanceof Error ? error.message : String(error));
        setApiState('login');
      });
    return () => {
      active = false;
    };
  }, [requiresApiLogin]);

  useEffect(() => {
    if (!requiresApiLogin) return;
    const handleAuthRequired = () => {
      setApiError('Sesi berakhir. Silakan login kembali.');
      setApiState('login');
    };
    window.addEventListener(API_AUTH_REQUIRED_EVENT, handleAuthRequired);
    return () => window.removeEventListener(API_AUTH_REQUIRED_EVENT, handleAuthRequired);
  }, [requiresApiLogin]);

  const handleLogin = async (username: string, password: string) => {
    setApiError('');
    await loginToApi(username, password);
    setApiState('authenticated');
  };

  const handleLogout = async () => {
    setActiveDocId(null);
    try {
      await logoutFromApi();
    } catch (error) {
      setApiError(error instanceof Error ? error.message : String(error));
    }
    setApiState('login');
  };

  if (apiState === 'checking') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-sm font-medium text-white">
        Memeriksa sesi backend...
      </main>
    );
  }

  if (apiState === 'login') {
    return (
      <ApiLoginScreen
        error={apiError}
        onLogin={handleLogin}
        onContinueOffline={() => {
          setApiError('');
          setApiState('local');
        }}
      />
    );
  }

  if (activeDocId) {
    return (
      <DocumentEditor
        documentId={activeDocId}
        onBack={() => setActiveDocId(null)}
      />
    );
  }

  return (
    <Dashboard
      onOpenDocument={(id) => setActiveDocId(id)}
      onLogout={apiState === 'authenticated' ? handleLogout : undefined}
    />
  );
};

export default App;
