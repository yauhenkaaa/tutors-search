import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, toQuery } from '../../api/client.js';
import { ErrorNote, LoadMoreButton, PriceHint } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';
import { BOOKING_STATUS } from '../../labels.js';

export default function TutorBookingsPage() {
  const [status, setStatus] = useState('');
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  async function reload(nextCursor, replace) {
    const data = await api(`/tutor/bookings${toQuery({ status, cursor: nextCursor, limit: 20 })}`);
    setItems((current) => (replace ? data.items || [] : [...current, ...(data.items || [])]));
    setCursor(data.next_cursor);
  }

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    api(`/tutor/bookings${toQuery({ status, limit: 20 })}`)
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
      await reload(cursor, false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  }

  async function refresh() {
    try {
      await reload(null, true);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <section className="stack bookings">
      <h2>Входящие заявки</h2>
      <label>
        Статус
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Все</option>
          {Object.entries(BOOKING_STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {loading ? <p className="muted">Загрузка…</p> : null}
      {!loading && items.length === 0 ? <p>Заявок нет.</p> : null}
      {items.map((booking) => (
        <TutorBooking key={booking.id} booking={booking} onChanged={refresh} />
      ))}
      <LoadMoreButton visible={Boolean(cursor)} pending={loadingMore} onClick={showMore} />
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function TutorBooking({ booking, onChanged }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function act(body) {
    setPending(true);
    setError('');
    try {
      await api(`/tutor/bookings/${booking.id}`, { method: 'PATCH', body });
      await onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="card stack">
      <h3>{booking.student_name}</h3>
      <p>{booking.subject_name} · {BOOKING_STATUS[booking.status] || booking.status}</p>
      <p>{formatWhen(booking.start_time)} – {formatWhen(booking.end_time)}</p>
      <PriceHint value={booking.reference_price_per_hour} caption="ориентир цены на момент записи" />
      {booking.rejection_reason ? <p>Причина отказа: {booking.rejection_reason}</p> : null}
      <p><Link to={`/tutor/chat/${booking.chat_id}`}>Открыть чат</Link></p>
      {booking.status === 'PENDING' ? (
        <div className="stack">
          <button type="button" className="button primary" disabled={pending} onClick={() => act({ action: 'confirm' })}>
            Подтвердить
          </button>
          <label>
            Причина отказа
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={2000} />
          </label>
          <button
            type="button"
            className="button danger"
            disabled={pending || !reason.trim()}
            onClick={() => act({ action: 'reject', rejection_reason: reason.trim() })}
          >
            Отклонить
          </button>
        </div>
      ) : null}
      {booking.status === 'CONFIRMED' ? (
        <button type="button" className="button" disabled={pending} onClick={() => act({ action: 'complete' })}>
          Отметить проведённым
        </button>
      ) : null}
      {booking.status === 'CONFIRMED' ? (
        <p className="muted">Отметить проведение можно после начала слота.</p>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </article>
  );
}
