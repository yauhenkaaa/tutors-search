import { Outlet } from 'react-router-dom';
import { CabinetNav } from '../../components/Layout.jsx';

const ITEMS = [
  { to: '/admin', label: 'Анкеты', end: true },
  { to: '/admin/reviews', label: 'Отзывы' },
  { to: '/admin/dictionaries', label: 'Справочники' },
  { to: '/admin/users', label: 'Пользователи' },
  { to: '/admin/cases', label: 'Разбор заявки' },
  { to: '/admin/profile', label: 'Профиль' },
];

export default function AdminLayout() {
  return (
    <section className="stack">
      <h1>Модерация</h1>
      <CabinetNav items={ITEMS} />
      <Outlet />
    </section>
  );
}
