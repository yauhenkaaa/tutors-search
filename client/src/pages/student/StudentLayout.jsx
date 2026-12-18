import { Outlet } from 'react-router-dom';
import { CabinetNav } from '../../components/Layout.jsx';

const ITEMS = [
  { to: '/student', label: 'Профиль', end: true },
  { to: '/student/bookings', label: 'Заявки' },
  { to: '/student/chat', label: 'Чат' },
];

export default function StudentLayout() {
  return (
    <section className="stack">
      <h1>Кабинет ученика</h1>
      <CabinetNav items={ITEMS} />
      <Outlet />
    </section>
  );
}
