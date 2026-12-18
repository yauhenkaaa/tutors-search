import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, toQuery } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { intentLocation } from '../auth/intent.js';
import GuestIntentActions from '../components/GuestIntentActions.jsx';
import { ErrorNote, LoadMoreButton, PriceHint } from '../components/ui.jsx';
import { errorText, formatWhen, yearsLabel } from '../format.js';

function slotGroups(slots) {
  const sorted = [...slots].sort((left, right) => new Date(left.start_time) - new Date(right.start_time));
  const groups = [];
  for (const slot of sorted) {
    const label = new Date(slot.start_time).toLocaleDateString('ru-RU', {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
    });
    const last = groups[groups.length - 1];
    if (!last || last.label !== label) groups.push({ label, slots: [slot] });
    else last.slots.push(slot);
  }
  return groups;
}

function slotTime(value) {
  return new Date(value).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}
import { FORMAT_LABEL } from '../labels.js';

export default function TutorCardPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, ready } = useAuth();
  const [tutor, setTutor] = useState(null);
  const [slots, setSlots] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [reviewCursor, setReviewCursor] = useState(null);
  const [slotId, setSlotId] = useState(null);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let live = true;
    setError('');
    setTutor(null);
    Promise.all([
      api(`/tutors/${id}`),
      api(`/tutors/${id}/slots`),
      api(`/tutors/${id}/reviews?limit=10`),
    ]).then(([card, slotList, reviewList]) => {
      if (!live) return;
      setTutor(card);
      setSlots((slotList.items || []).filter((slot) => slot.status === 'free'));
      setReviews(reviewList.items || []);
      setReviewCursor(reviewList.next_cursor);
    }).catch((err) => {
      if (live) setError(errorText(err));
    });
    return () => {
      live = false;
    };
  }, [id]);

  async function showMoreReviews() {
    setLoadingMore(true);
    try {
      const data = await api(`/tutors/${id}/reviews${toQuery({ cursor: reviewCursor, limit: 10 })}`);
      setReviews((current) => [...current, ...(data.items || [])]);
      setReviewCursor(data.next_cursor);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <article className="stack">
      <p><Link to="/tutors">К каталогу</Link></p>
      <ErrorNote>{error}</ErrorNote>
      {!tutor ? null : (
        <>
          <header className="tutor-head">
            {tutor.photo_url
              ? <img className="avatar large" src={tutor.photo_url} alt="" />
              : <div className="avatar large" aria-hidden="true">{tutor.full_name.slice(0, 1)}</div>}
            <div>
              <h1>{tutor.full_name}</h1>
              <p className="muted">{tutor.city?.name}</p>
              {(tutor.metro_stations || []).length ? (
                <p className="muted">Метро: {tutor.metro_stations.map((station) => station.name).join(', ')}</p>
              ) : null}
            </div>
          </header>
          <p>{tutor.bio}</p>
          <p>Предметы: {(tutor.subjects || []).map((subject) => subject.name).join(', ')}</p>
          {(tutor.categories || []).length ? (
            <p>Категории: {tutor.categories.map((category) => category.name).join(', ')}</p>
          ) : null}
          <p>Формат: {(tutor.formats || []).map((format) => FORMAT_LABEL[format] || format).join(', ')}</p>
          <p>Стаж: {yearsLabel(tutor.experience_years)}</p>
          <p>Рейтинг: {tutor.rating_avg == null ? 'нет оценок' : tutor.rating_avg} · отзывов: {tutor.reviews_count}</p>
          {tutor.documents_verified ? <p className="badge">Документы проверены</p> : <p className="muted">Документы ещё не подтверждены</p>}
          <PriceHint value={tutor.price_per_hour} />
          <section className="stack">
            <h2>Свободные слоты</h2>
            <div className="slot-panel">
              {slots.length === 0 ? <p className="muted">Свободных слотов нет.</p> : (
                <div className="stack">
                  {slotGroups(slots).map((group) => (
                    <div key={group.label} className="slot-day">
                      <h3>{group.label}</h3>
                      <ul className="slot-list">
                        {group.slots.map((slot) => (
                          <li key={slot.id}>
                            <button
                              type="button"
                              className={slotId === slot.id ? 'button primary' : 'button'}
                              aria-pressed={slotId === slot.id}
                              onClick={() => setSlotId(slot.id)}
                            >
                              {slotTime(slot.start_time)}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
              {ready ? (
                <GuestIntentActions
                  tutorId={tutor.id}
                  slotId={slotId}
                  user={user}
                  onContinue={(intent) => navigate(intentLocation(intent))}
                />
              ) : <p className="muted">Загрузка…</p>}
            </div>
            <p className="muted">Слот длится 60 минут. Выберите время и нажмите «Записаться».</p>
          </section>
          <section className="stack">
            <h2>Отзывы</h2>
            {reviews.length === 0 ? <p className="muted">Отзывов пока нет.</p> : reviews.map((review) => (
              <article key={review.id} className="card">
                <p><strong>{review.author_name}</strong> · {review.rating} из 5</p>
                <p>{review.text}</p>
                <p className="muted">{formatWhen(review.created_at)}</p>
                {review.reply ? (
                  <blockquote>
                    <p>Ответ преподавателя: {review.reply.text}</p>
                  </blockquote>
                ) : null}
              </article>
            ))}
            <LoadMoreButton visible={Boolean(reviewCursor)} pending={loadingMore} onClick={showMoreReviews} />
          </section>
        </>
      )}
    </article>
  );
}
