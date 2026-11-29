import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setInMemoryAccessToken, setInMemoryVaultToken } from '../services/api';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  needsSetup: boolean;
  databaseMode: string;
  isPersistent: boolean;
  refreshSession: () => Promise<void>;
  login: (email: string, password: string, rememberMe: boolean) => Promise<{ requires2FA?: boolean; challengeToken?: string }>;
  verify2FA: (challengeToken: string, code: string) => Promise<void>;
  setupOwner: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserLocal: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const ACTIVE_WORKSPACE_KEY = 'lool_workspace_active';

function markActiveWorkspaceTab() {
  try {
    sessionStorage.setItem(ACTIVE_WORKSPACE_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function clearActiveWorkspaceTab() {
  try {
    sessionStorage.removeItem(ACTIVE_WORKSPACE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function hasActiveWorkspaceTab(): boolean {
  try {
    return sessionStorage.getItem(ACTIVE_WORKSPACE_KEY) === '1';
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [databaseMode, setDatabaseMode] = useState<string>('unknown');
  const [isPersistent, setIsPersistent] = useState<boolean>(true);

  const clearClientSession = useCallback(() => {
    clearActiveWorkspaceTab();
    setInMemoryAccessToken(null);
    setInMemoryVaultToken(null);
    setUser(null);
  }, []);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    try {
      const setupRes = await api.get('/auth/setup-status');
      const setupPayload = setupRes.data?.data || {};
      const setupRequired = Boolean(setupPayload.needsSetup);
      setNeedsSetup(setupRequired);
      setDatabaseMode(setupPayload.databaseMode || 'unknown');
      setIsPersistent(setupPayload.isPersistent !== false);

      if (!setupRequired) {
        try {
          const refreshRes = await api.post('/auth/refresh');
          const token = refreshRes.data?.data?.accessToken;
          const userData = refreshRes.data?.data?.user;
          const rememberMe = Boolean(refreshRes.data?.data?.rememberMe);
          const onAdminPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
          const isTabActive = hasActiveWorkspaceTab();

          if (token && userData) {
            if (!rememberMe && (!isTabActive || !onAdminPath)) {
              clearClientSession();
              await api.post('/auth/logout').catch(() => {});
            } else {
              markActiveWorkspaceTab();
              setInMemoryAccessToken(token);
              setUser(userData);
            }
          }
        } catch {
          clearClientSession();
        }
      }
    } catch {
      clearClientSession();
    } finally {
      setLoading(false);
    }
  }, [clearClientSession]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = async (email: string, password: string, rememberMe: boolean) => {
    const res = await api.post('/auth/login', { email, password, rememberMe });
    const payload = res.data?.data;
    if (payload?.requires2FA) {
      return { requires2FA: true, challengeToken: payload.challengeToken };
    }
    markActiveWorkspaceTab();
    setInMemoryAccessToken(payload.accessToken);
    setUser(payload.user);
    setNeedsSetup(false);
    return { requires2FA: false };
  };

  const verify2FA = async (challengeToken: string, code: string) => {
    const res = await api.post('/auth/verify-2fa', { challengeToken, code });
    const payload = res.data?.data;
    markActiveWorkspaceTab();
    setInMemoryAccessToken(payload.accessToken);
    setUser(payload.user);
    setNeedsSetup(false);
  };

  const setupOwner = async (fullName: string, email: string, password: string) => {
    const res = await api.post('/auth/setup', { fullName, email, password });
    const payload = res.data?.data;
    markActiveWorkspaceTab();
    setInMemoryAccessToken(payload.accessToken);
    setUser(payload.user);
    setNeedsSetup(false);
  };

  const logout = useCallback(async () => {
    clearClientSession();
    try {
      await api.post('/auth/logout');
    } catch {
      // session already cleared on client
    }
  }, [clearClientSession]);

  const updateUserLocal = (u: User) => setUser(u);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        needsSetup,
        databaseMode,
        isPersistent,
        refreshSession,
        login,
        verify2FA,
        setupOwner,
        logout,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
