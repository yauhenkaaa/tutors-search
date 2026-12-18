import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, loadSession, logoutRequest, resetSession, setAccessToken } from '../api/client.js';
import { consumeTutorIntent, intentLocation } from './intent.js';
import { cabinetPath, pathAllowed } from '../labels.js';

const AuthContext = createContext(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('Нужен AuthProvider');
  return context;
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const nextRef = useRef(null);
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    let live = true;
    loadSession()
      .then((me) => {
        if (live) setUser(me);
      })
      .catch(() => {
        if (live) setUser(null);
      })
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);

  const openAuth = useCallback((next) => {
    nextRef.current = typeof next === 'string' ? next : null;
    setAuthOpen(true);
  }, []);

  const closeAuth = useCallback(() => {
    setAuthOpen(false);
  }, []);

  const finishAuth = useCallback((me) => {
    setUser(me);
    setAuthOpen(false);
    const intent = consumeTutorIntent();
    if (
      intent?.tutorId
      && me?.role === 'STUDENT'
      && (intent.type === 'booking' || intent.type === 'review' || intent.type === 'chat')
    ) {
      nextRef.current = null;
      navigate(intentLocation(intent), { replace: true });
      return me;
    }
    const next = nextRef.current;
    nextRef.current = null;
    if (next && pathAllowed(me.role, next)) navigate(next, { replace: true });
    else navigate(cabinetPath(me.role), { replace: true });
    return me;
  }, [navigate]);

  const login = useCallback(async (email, password) => {
    const data = await api('/auth/login', {
      method: 'POST',
      auth: false,
      body: { email, password },
    });
    setAccessToken(data.access_token);
    const me = await api('/auth/me');
    return finishAuth(me);
  }, [finishAuth]);

  const register = useCallback(async (payload) => {
    const data = await api('/auth/register', {
      method: 'POST',
      auth: false,
      body: payload,
    });
    setAccessToken(data.access_token);
    const me = await api('/auth/me');
    return finishAuth(me);
  }, [finishAuth]);

  const logout = useCallback(async () => {
    await logoutRequest();
    setUser(null);
    navigate('/', { replace: true });
  }, [navigate]);

  const deleteAccount = useCallback(async () => {
    await api('/auth/me', { method: 'DELETE' });
    resetSession();
    setUser(null);
    navigate('/', { replace: true });
  }, [navigate]);

  const reloadMe = useCallback(async () => {
    const me = await api('/auth/me');
    setUser(me);
    return me;
  }, []);

  const value = useMemo(() => ({
    user,
    ready,
    authOpen,
    openAuth,
    closeAuth,
    login,
    register,
    logout,
    deleteAccount,
    reloadMe,
  }), [user, ready, authOpen, openAuth, closeAuth, login, register, logout, deleteAccount, reloadMe]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
