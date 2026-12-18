import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { ErrorNote, PriceHint } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';

export default function StudentBookPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const tutorId = params.get('tutorId');
  const [tutor, setTutor] = useState(null);
  const [slots, setSlots] = useState([]);
  const [slotId, setSlotId] = useState(params.get('slotId') || '');
  const [subjectId, setSubjectId] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!tutorId) return undefined;
    let live = true;
    Promise.all([api(`/tutors/${tutorId}`), api(`/tutors/${tutorId}/slots`)])
      .then(([card, slotList]) => {
        if (!live) return;
        setTutor(card);
        const free = (slotList.items || []).filter((slot) => slot.status === 'free');
        setSlots(free);
        if (card.subjects?.length === 1) setSubjectId(String(card.subjects[0].id));
      })
      .catch((err) => {
        if (live) setError(errorText(err));
      });
    return () => {
      live = false;
    };
  }, [tutorId]);

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      await api('/bookings', {
        method: 'POST',
        body: { slot_id: Number(slotId), subject_id: Number(subjectId) },
      });
      navigate('/student/bookings', { replace: true });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  if (!tutorId) {
    return <p>Выберите преподавателя в <Link to="/tutors">каталоге</Link>.</p>;
  }

  return (
    <section className="stack">
      <h2>Запись на занятие</h2>
      {tutor ? (
        <>
          <p>{tutor.full_name}</p>
          <PriceHint value={tutor.price_per_hour} />
          <p className="muted">В заявку попадёт снимок ориентира. Платформа не выставляет счёт.</p>
        </>
      ) : null}
      <form className="stack" onSubmit={onSubmit}>
        <label>
          Предмет
          <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)} required>
            <option value="">Выберите предмет</option>
            {(tutor?.subjects || []).map((subject) => (
              <option key={subject.id} value={subject.id}>{subject.name}</option>
            ))}
          </select>
        </label>
        <label>
          Свободный слот
          <select value={slotId} onChange={(event) => setSlotId(event.target.value)} required>
            <option value="">Выберите время</option>
            {slots.map((slot) => (
              <option key={slot.id} value={slot.id}>{formatWhen(slot.start_time)}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="button primary" disabled={pending}>Подтвердить запись</button>
      </form>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
