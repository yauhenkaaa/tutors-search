import { NavLink, Outlet } from 'react-router-dom';
import { Suspense } from 'react';
import { AuthModal } from '../auth/AuthModal.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { cabinetPath, ROLE_LABEL } from '../labels.js';

const INFO_LINKS = [
  ['/pages/about', 'О платформе'],
  ['/pages/faq', 'Вопросы'],
  ['/pages/rules', 'Правила'],
  ['/pages/contacts', 'Контакты'],
];

export function Layout() {
  const { user, ready, authOpen, openAuth, closeAuth, logout } = useAuth();

  return (
    <div className="app-shell">
      <header className="site-header">
        <NavLink className="brand" to="/">Репетиторы</NavLink>
        <div className="header-actions">
          {ready && user ? (
            <>
              {user.avatar_url || user.tutor_profile?.photo_url ? (
                <img
                  className="avatar small"
                  src={user.avatar_url || user.tutor_profile.photo_url}
                  alt=""
                />
              ) : null}
              <NavLink to={cabinetPath(user.role)}>{ROLE_LABEL[user.role] || 'Кабинет'}</NavLink>
              <button type="button" className="button ghost" onClick={logout}>Выйти</button>
            </>
          ) : (
            <button type="button" className="button primary login-button" onClick={() => openAuth(null)}>Войти</button>
          )}
        </div>
      </header>
      <main>
        <Suspense fallback={<p className="muted">Загрузка…</p>}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="site-footer">
        <nav className="bottom-nav" aria-label="Разделы сайта">
          <NavLink to="/tutors">Каталог</NavLink>
          {INFO_LINKS.map(([to, label]) => (
            <NavLink key={to} to={to}>{label}</NavLink>
          ))}
        </nav>
        <p className="footer-note">Ориентир цены показывает ставку преподавателя и не является оплатой.</p>
      </footer>
      {authOpen ? <AuthModal onClose={closeAuth} /> : null}
    </div>
  );
}

export function CabinetNav({ items }) {
  return (
    <nav className="tabs" aria-label="Разделы кабинета">
      {items.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end}>
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
