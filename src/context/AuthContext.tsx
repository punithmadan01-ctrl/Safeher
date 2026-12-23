import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '../lib/api.ts';
import type { SafeUser, UserPrivacySetting, UserProfile } from '../types.ts';

interface AuthState {
  user: SafeUser | null;
  profile: UserProfile | null;
  privacy: UserPrivacySetting | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setSession: (payload: {
    token?: string;
    user: SafeUser;
    profile: UserProfile | null;
    privacy: UserPrivacySetting | null;
  }) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privacy, setPrivacy] = useState<UserPrivacySetting | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refresh = useCallback(async () => {
    try {
      const data = await apiFetch<{
        user: SafeUser;
        profile: UserProfile | null;
        privacy: UserPrivacySetting | null;
      }>('/api/auth/me');
      setUser(data.user);
      setProfile(data.profile);
      setPrivacy(data.privacy);
    } catch {
      setUser(null);
      setProfile(null);
      setPrivacy(null);
      if (getStoredToken()) {
        setStoredToken(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setSession = useCallback(
    (payload: {
      token?: string;
      user: SafeUser;
      profile: UserProfile | null;
      privacy: UserPrivacySetting | null;
    }) => {
      if (payload.token) setStoredToken(payload.token);
      setUser(payload.user);
      setProfile(payload.profile);
      setPrivacy(payload.privacy);
      setLoading(false);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    } finally {
      setStoredToken(null);
      setUser(null);
      setProfile(null);
      setPrivacy(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, profile, privacy, loading, refresh, setSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
