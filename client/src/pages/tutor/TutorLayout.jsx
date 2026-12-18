import { Outlet } from 'react-router-dom';
import { CabinetNav } from '../../components/Layout.jsx';

const ITEMS = [
  { to: '/tutor', label: 'Анкета', end: true },
  { to: '/tutor/documents', label: 'Документы' },
  { to: '/tutor/slots', label: 'Слоты' },
  { to: '/tutor/bookings', label: 'Заявки' },
  { to: '/tutor/reviews', label: 'Отзывы' },
  { to: '/tutor/chat', label: 'Чат' },
];

export default function TutorLayout() {
  return (
    <section className="stack">
      <h1>Кабинет преподавателя</h1>
      <CabinetNav items={ITEMS} />
      <Outlet />
    </section>
  );
}
