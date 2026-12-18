import { Outlet } from 'react-router-dom';
import { CabinetNav } from '../../components/Layout.jsx';

const ITEMS = [
  { to: '/owner', label: 'Администраторы', end: true },
  { to: '/owner/settings', label: 'Отмена', end: true },
  { to: '/owner/analytics', label: 'Аналитика' },
  { to: '/owner/audit', label: 'Журнал' },
  { to: '/owner/profile', label: 'Профиль' },
];

export default function OwnerLayout() {
  return (
    <section className="stack">
      <h1>Панель владельца</h1>
      <CabinetNav items={ITEMS} />
      <Outlet />
    </section>
  );
}
