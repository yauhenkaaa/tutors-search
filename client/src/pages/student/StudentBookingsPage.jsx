import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, toQuery } from '../../api/client.js';
import { ErrorNote, LoadMoreButton, PriceHint } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';
import { BOOKING_STATUS } from '../../labels.js';

export default function StudentBookingsPage() {
  const [status, setStatus] = useState('');
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  async function load(nextCursor, replace) {
    const data = await api(`/student/bookings${toQuery({ status, cursor: nextCursor, limit: 20 })}`);
    setItems((current) => (replace ? data.items || [] : [...current, ...(data.items || [])]));
    setCursor(data.next_cursor);
  }

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    api(`/student/bookings${toQuery({ status, limit: 20 })}`)
      .then((data) => {
        if (!live) return;
        setItems(data.items || []);
        setCursor(data.next_cursor);
      })
      .catch((err) => {
        if (live) setError(errorText(err));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [status]);

  async function showMore() {
    setLoadingMore(true);
    try {
      await load(cursor, false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  }

  async function reload() {
    setError('');
    try {
      await load(null, true);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <section className="stack bookings">
      <h2>Мои заявки</h2>
      <label>
        Статус
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Все</option>
          {Object.entries(BOOKING_STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {loading ? <p className="muted">Загрузка…</p> : null}
      {!loading && items.length === 0 ? <p>Заявок нет. <Link to="/tutors">Открыть каталог</Link></p> : null}
      {items.map((booking) => (
        <BookingRow key={booking.id} booking={booking} onChanged={reload} />
      ))}
      <LoadMoreButton visible={Boolean(cursor)} pending={loadingMore} onClick={showMore} />
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function BookingRow({ booking, onChanged }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const canCancel = booking.status === 'PENDING' || booking.status === 'CONFIRMED';

  async function cancel(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const body = reason.trim() ? { reason: reason.trim() } : undefined;
      await api(`/bookings/${booking.id}/cancel`, { method: 'POST', body });
      await onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="card stack">
      <h3>{booking.tutor_name}</h3>
      <p>
        {booking.subject_name}
        {' '}
        <span className={`badge status-${booking.status}`}>{BOOKING_STATUS[booking.status] || booking.status}</span>
      </p>
      <p>{formatWhen(booking.start_time)} – {formatWhen(booking.end_time)}</p>
      <PriceHint value={booking.reference_price_per_hour} caption="ориентир цены на момент записи" />
      <p className="muted">Отмена возможна раньше чем за {booking.cancel_before_hours} ч. до начала. Штрафа нет.</p>
      {booking.rejection_reason ? <p>Причина отказа: {booking.rejection_reason}</p> : null}
      <p><Link to={`/student/chat/${booking.chat_id}`}>Открыть чат</Link></p>
      {booking.status === 'COMPLETED' ? (
        <p><Link to={`/student/review?tutorId=${booking.tutor_id}`}>Оставить отзыв</Link></p>
      ) : null}
      {canCancel ? (
        <form className="stack" onSubmit={cancel}>
          <label>
            Причина отмены
            <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} />
          </label>
          <button type="submit" className="button danger" disabled={pending}>Отменить заявку</button>
        </form>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </article>
  );
}
