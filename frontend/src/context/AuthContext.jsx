import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiRequest, getStoredToken, setStoredToken, setAuthFailureHandler } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const hydrateSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setProfile(null);
      setLoading(false);
      return;
    }

    try {
      const data = await apiRequest('/api/auth/me', { token });
      setProfile(data.profile);
      setAuthError('');
    } catch (err) {
      // Clear token immediately on 401/403 (including disabled General accounts)
      if (err.status === 401 || err.status === 403) {
        setStoredToken('');
        setProfile(null);
        if (err.code === 'ACCOUNT_DISABLED') {
          setAuthError('Your account has been disabled by the Administrator.');
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setAuthFailureHandler((err) => {
      setStoredToken('');
      setProfile(null);
      if (err.code === 'ACCOUNT_DISABLED') {
        setAuthError('Your account has been disabled by the Administrator.');
      } else {
        setAuthError('Your session has expired. Please sign in again.');
      }
    });
    return () => setAuthFailureHandler(null);
  }, []);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  const login = useCallback(async (loginId, password) => {
    setAuthError('');
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: { login_id: loginId, password },
    });

    if (data?.session?.access_token) {
      setStoredToken(data.session.access_token);
    }
    setProfile(data.profile);
    return data.profile;
  }, []);

  const logout = useCallback(() => {
    setStoredToken('');
    setProfile(null);
    setAuthError('');
  }, []);

  const value = {
    profile,
    loading,
    authError,
    isAuthenticated: Boolean(profile),
    isAdmin: profile?.role === 'admin',
    isGeneral: profile?.role === 'general',
    login,
    logout,
    refreshProfile: hydrateSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
