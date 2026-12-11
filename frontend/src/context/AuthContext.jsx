import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, saveToken, clearToken, getToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null); // e.g. "session expired" shown on the login page
  // 'members' (website), 'officers' (desktop app) or 'all' — who signs in here.
  const [portal, setPortal] = useState(null);

  useEffect(() => {
    api.health().then((h) => setPortal(
      // Website that also takes officer logins (OFFICERS_ONLINE): one login for everyone.
      h.portal === 'members' && h.roles?.includes('admin') ? 'all' : (h.portal || 'all')
    )).catch(() => setPortal('all'));
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api.me()
      .then((data) => setUser(data.user))
      .catch(() => clearToken())
      .finally(() => setLoading(false));
  }, []);

  // Any API call that finds the session expired/revoked logs the user out;
  // one that needs a password change flags it so the router can redirect.
  useEffect(() => {
    const onExpired = (e) => {
      setUser(null);
      setNotice(e.detail?.message || 'Your session has expired. Please log in again.');
    };
    const onPasswordChange = () => setUser((u) => (u ? { ...u, mustChangePassword: true } : u));
    window.addEventListener('auth:expired', onExpired);
    window.addEventListener('auth:password-change-required', onPasswordChange);
    return () => {
      window.removeEventListener('auth:expired', onExpired);
      window.removeEventListener('auth:password-change-required', onPasswordChange);
    };
  }, []);

  const setSession = useCallback((token, nextUser) => {
    saveToken(token);
    setUser(nextUser);
    setNotice(null);
  }, []);

  async function login(identifier, password) {
    const data = await api.login(identifier, password);
    setSession(data.token, data.user);
    return data.user;
  }

  const logout = useCallback(() => {
    // Lets open forms send their unsaved drafts while the session is still valid.
    window.dispatchEvent(new Event('auth:before-logout'));
    api.logout().catch(() => {});
    clearToken();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, setSession, notice, setNotice, portal }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function homePathFor(user) {
  if (!user) return '/login';
  return user.role === 'member' ? '/my-home' : '/dashboard';
}
