'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, ApiError, clearToken, getToken, setToken, setUnauthorizedHandler } from './api';
import type { AuthResponse, Role, User } from './types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function dashboardPathFor(role: Role): string {
  return role === 'ADMIN' ? '/dashboard' : '/interventions';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const logout = useCallback(() => {
    // Stateless API: notify the backend (best effort) then discard the token locally.
    void apiFetch<{ message?: string }>('/auth/logout', { method: 'POST' }).catch(() => undefined);
    clearToken();
    setTokenState(null);
    setUser(null);
    router.replace('/login');
  }, [router]);

  // Register the global 401 handler: any authenticated call that returns 401 logs out.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearToken();
      if (mountedRef.current) {
        setTokenState(null);
        setUser(null);
        setLoading(false);
      }
      router.replace('/login');
    });
    return () => setUnauthorizedHandler(null);
  }, [router]);

  // On mount: restore session by validating the stored token against GET /auth/me.
  useEffect(() => {
    let cancelled = false;
    const stored = getToken();
    if (!stored) {
      setLoading(false);
      return;
    }
    setTokenState(stored);
    (async () => {
      try {
        const res = await apiFetch<{ user: User }>('/auth/me', { method: 'GET' });
        if (cancelled) return;
        setUser(res.data.user);
      } catch (err) {
        if (cancelled) return;
        // Only clear the token when the session is actually invalid (401/403/404).
        // A network failure (status 0) keeps the token so the user can retry later.
        if (!(err instanceof ApiError) || err.status !== 0) {
          clearToken();
          setTokenState(null);
        }
        setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
    const { token: newToken, user: newUser } = res.data;
    setToken(newToken);
    setTokenState(newToken);
    setUser(newUser);
    setLoading(false);
    return newUser;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, token, loading, login, logout }),
    [user, token, loading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
