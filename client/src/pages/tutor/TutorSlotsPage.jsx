import { useEffect, useState } from 'react';
import { api, toQuery } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ErrorNote } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';
import { SLOT_STATUS } from '../../labels.js';

export default function TutorSlotsPage() {
  const { user } = useAuth();
  const [start, setStart] = useState('');
  const [slots, setSlots] = useState([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function load() {
    if (!user?.id) return;
    const from = new Date();
    const to = new Date(from.getTime() + 90 * 24 * 60 * 60 * 1000);
    const data = await api(`/tutors/${user.id}/slots${toQuery({ from: from.toISOString(), to: to.toISOString() })}`);
    setSlots(data.items || []);
  }

  useEffect(() => {
    let live = true;
    load()
      .catch((err) => {
        if (!live) return;
        if (err.status === 404) {
          setError('Список слотов публичной анкеты появится после публикации. Созданные слоты можно удалить, когда они видны здесь.');
          return;
        }
        setError(errorText(err));
      });
    return () => {
      live = false;
    };
  }, [user?.id]);

  async function onSubmit(event) {
    event.preventDefault();
    const date = new Date(start);
    if (Number.isNaN(date.getTime())) {
      setError('Укажите начало слота');
      return;
    }
    setPending(true);
    setError('');
    try {
      const created = await api('/tutor/slots', { method: 'POST', body: { start_time: date.toISOString() } });
      setStart('');
      setSlots((current) => [...current.filter((slot) => slot.id !== created.id), created]
        .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time))));
      try {
        await load();
      } catch (loadError) {
        if (loadError.status !== 404) throw loadError;
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  async function remove(id) {
    setError('');
    try {
      await api(`/tutor/slots/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <section className="stack">
      <h2>Слоты</h2>
      <p className="muted">Занятие длится 60 минут. Конец слота ставит сервер, статус при создании — свободный.</p>
      <form className="row" onSubmit={onSubmit}>
        <label>
          Начало
          <input type="datetime-local" value={start} onChange={(event) => setStart(event.target.value)} required />
        </label>
        <button type="submit" className="button primary" disabled={pending}>Добавить слот</button>
      </form>
      {slots.length === 0 ? <p>Слотов в ближайшие 90 дней нет.</p> : (
        <ul className="plain-list">
          {slots.map((slot) => (
            <li key={slot.id} className="card row">
              <span>{formatWhen(slot.start_time)} · {SLOT_STATUS[slot.status] || slot.status}</span>
              {slot.status === 'free' ? (
                <button type="button" className="button danger" onClick={() => remove(slot.id)}>Удалить</button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
