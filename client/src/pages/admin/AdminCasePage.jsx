import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { ErrorNote, PriceHint } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';
import { BOOKING_STATUS, ROLE_LABEL, USER_STATUS } from '../../labels.js';

export default function AdminCasePage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const [caseId, setCaseId] = useState(bookingId || '');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bookingId) {
      setData(null);
      return undefined;
    }
    let live = true;
    setError('');
    api(`/admin/cases/${bookingId}`)
      .then((payload) => {
        if (live) setData(payload);
      })
      .catch((err) => {
        if (live) {
          setData(null);
          setError(errorText(err));
        }
      });
    return () => {
      live = false;
    };
  }, [bookingId]);

  function openCase(event) {
    event.preventDefault();
    if (!caseId) return;
    navigate(`/admin/cases/${caseId}`);
  }

  return (
    <section className="stack bookings">
      <h2>Разбор заявки</h2>
      <p className="muted">Только чтение: заявка, участники и сообщения. Ответить из этого экрана нельзя.</p>
      <form className="row" onSubmit={openCase}>
        <label>
          Номер заявки
          <input value={caseId} onChange={(event) => setCaseId(event.target.value)} inputMode="numeric" required />
        </label>
        <button type="submit" className="button primary">Открыть</button>
      </form>
      {data ? (
        <>
          <article className="card stack">
            <h3>Заявка {data.booking.id}</h3>
            <p>{BOOKING_STATUS[data.booking.status] || data.booking.status} · {data.booking.subject_name}</p>
            <p>{formatWhen(data.booking.start_time)} – {formatWhen(data.booking.end_time)}</p>
            <PriceHint value={data.booking.reference_price_per_hour} caption="ориентир цены на момент записи" />
            {data.booking.rejection_reason ? <p>Причина отказа: {data.booking.rejection_reason}</p> : null}
          </article>
          <Participant title="Ученик" person={data.student} />
          <Participant title="Преподаватель" person={data.tutor} />
          <section className="stack">
            <h3>Сообщения</h3>
            {(data.messages || []).length === 0 ? <p className="muted">Сообщений нет.</p> : (
              <ul className="messages">
                {data.messages.map((message) => (
                  <li key={message.id}>
                    <p>{message.text}</p>
                    <time dateTime={message.created_at}>{formatWhen(message.created_at)} · id {message.sender_id}</time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function Participant({ title, person }) {
  if (!person) return null;
  return (
    <article className="card">
      <h3>{title}</h3>
      <p>{person.full_name}</p>
      <p>{person.email}{person.phone ? ` · ${person.phone}` : ''}</p>
      <p>{ROLE_LABEL[person.role] || person.role} · {USER_STATUS[person.status] || person.status}</p>
      <p><Link to={`/admin/users?userId=${person.id}`}>Блокировка</Link></p>
    </article>
  );
}
