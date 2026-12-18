import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

export function RequireRole({ roles, children }) {
  const { user, ready, openAuth } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (ready && !user) openAuth(`${location.pathname}${location.search}`);
  }, [ready, user, location.pathname, location.search, openAuth]);

  if (!ready) return <p className="muted">Загрузка…</p>;
  if (!user) {
    return <p>Чтобы открыть кабинет, войдите или зарегистрируйтесь.</p>;
  }
  if (!roles.includes(user.role)) {
    return <p>Этот раздел недоступен для вашей роли.</p>;
  }
  return children;
}
