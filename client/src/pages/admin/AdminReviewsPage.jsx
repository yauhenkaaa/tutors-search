import { useState } from 'react';
import { api, toQuery } from '../../api/client.js';
import { ErrorNote, LoadMoreButton } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';

export default function AdminReviewsPage() {
  const [reviewId, setReviewId] = useState('');
  const [tutorId, setTutorId] = useState('');
  const [reviews, setReviews] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);

  async function hide(id) {
    setError('');
    setNotice('');
    try {
      const result = await api(`/admin/reviews/${id}`, { method: 'DELETE' });
      setNotice(`Отзыв ${result.id} скрыт.`);
      setReviews((current) => current.filter((review) => review.id !== result.id));
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function loadTutor(nextCursor, replace) {
    const data = await api(`/tutors/${tutorId}/reviews${toQuery({ cursor: nextCursor, limit: 20 })}`);
    setReviews((current) => (replace ? data.items || [] : [...current, ...(data.items || [])]));
    setCursor(data.next_cursor);
  }

  async function onTutor(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      await loadTutor(null, true);
    } catch (err) {
      setReviews([]);
      setCursor(null);
      setError(errorText(err));
    }
  }

  async function showMore() {
    setLoadingMore(true);
    try {
      await loadTutor(cursor, false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="stack">
      <h2>Скрытие отзывов</h2>
      <p className="muted">Удаление мягкое: отзыв скрывается из каталога, строка остаётся, рейтинг пересчитывается.</p>
      <form className="row" onSubmit={(event) => { event.preventDefault(); hide(reviewId); }}>
        <label>
          Идентификатор отзыва
          <input value={reviewId} onChange={(event) => setReviewId(event.target.value)} inputMode="numeric" required />
        </label>
        <button type="submit" className="button danger">Скрыть отзыв</button>
      </form>
      <form className="row" onSubmit={onTutor}>
        <label>
          Идентификатор преподавателя
          <input value={tutorId} onChange={(event) => setTutorId(event.target.value)} inputMode="numeric" required />
        </label>
        <button type="submit" className="button">Показать отзывы</button>
      </form>
      {reviews.map((review) => (
        <article key={review.id} className="card stack">
          <p><strong>{review.author_name}</strong> · {review.rating} из 5 · id {review.id}</p>
          <p>{review.text}</p>
          <p className="muted">{formatWhen(review.created_at)}</p>
          <button type="button" className="button danger" onClick={() => hide(review.id)}>Скрыть</button>
        </article>
      ))}
      <LoadMoreButton visible={Boolean(cursor)} pending={loadingMore} onClick={showMore} />
      {notice ? <p className="notice">{notice}</p> : null}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
