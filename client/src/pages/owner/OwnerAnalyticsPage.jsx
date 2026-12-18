import { useState } from 'react';
import { api, toQuery } from '../../api/client.js';
import { ErrorNote } from '../../components/ui.jsx';
import { dateInputValue, errorText } from '../../format.js';
import { BOOKING_STATUS, ROLE_LABEL } from '../../labels.js';

export default function OwnerAnalyticsPage() {
  const today = new Date();
  const monthAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30);
  const [from, setFrom] = useState(dateInputValue(monthAgo));
  const [to, setTo] = useState(dateInputValue(today));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const report = await api(`/owner/analytics${toQuery({ from, to })}`);
      setData(report);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="stack">
      <h2>Аналитика</h2>
      <p className="muted">Пользователи, заявки и поиск. Денежных показателей нет.</p>
      <form className="row" onSubmit={onSubmit}>
        <label>
          С
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} required />
        </label>
        <label>
          По
          <input type="date" value={to} onChange={(event) => setTo(event.target.value)} required />
        </label>
        <button type="submit" className="button primary" disabled={pending}>Показать</button>
      </form>
      {data ? <AnalyticsReport data={data} /> : null}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function AnalyticsReport({ data }) {
  const bookings = data.bookings_by_status || {};
  const roles = data.users_by_role || {};
  const bookingTotal = Object.values(bookings).reduce((sum, value) => sum + Number(value || 0), 0);
  return (
    <div className="stat-grid">
      <article className="card">
        <h3>Пользователи</h3>
        <p className="stat">{data.users_total}</p>
        <ul>
          {Object.entries(roles).map(([role, count]) => (
            <li key={role}>{ROLE_LABEL[role] || role}: {count}</li>
          ))}
        </ul>
        <p>Регистрации за период: {data.registrations}</p>
        <p>DAU: {data.dau}</p>
        <p>MAU: {data.mau}</p>
      </article>
      <article className="card">
        <h3>Заявки</h3>
        <p className="stat">{bookingTotal}</p>
        <ul>
          {Object.entries(BOOKING_STATUS).map(([status, label]) => (
            <li key={status}>{label}: {bookings[status] ?? 0}</li>
          ))}
        </ul>
      </article>
      <article className="card">
        <h3>Поиск</h3>
        <p className="stat">{formatConversion(data.search_to_booking_conversion)}</p>
        <p>Конверсия поиска в заявку за {data.from} – {data.to}.</p>
        <p className="muted">Это отношение созданных заявок к поисковым просмотрам. Если просмотров не было, значение 0.</p>
      </article>
    </div>
  );
}

function formatConversion(value) {
  const number = Number(value);
  if (Number.isNaN(number)) return '—';
  if (number <= 1) {
    return `${new Intl.NumberFormat('ru-RU', { style: 'percent', maximumFractionDigits: 1 }).format(number)}`;
  }
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 4 }).format(number);
}
