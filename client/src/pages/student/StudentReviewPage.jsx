import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { ErrorNote } from '../../components/ui.jsx';
import { errorText } from '../../format.js';

export default function StudentReviewPage() {
  const [params] = useSearchParams();
  const tutorId = params.get('tutorId');
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      const review = await api(`/tutors/${tutorId}/reviews`, {
        method: 'POST',
        body: { rating: Number(rating), text: text.trim() },
      });
      setDone(review);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  if (!tutorId) {
    return (
      <p>
        Отзыв предлагается в списке заявок, когда занятие уже проведено.{' '}
        <Link to="/student/bookings">К заявкам</Link>
      </p>
    );
  }

  if (done) {
    return (
      <section className="stack">
        <h2>Отзыв опубликован</h2>
        <p>{done.rating} из 5. {done.text}</p>
        <Link to={`/tutors/${tutorId}`}>К анкете</Link>
      </section>
    );
  }

  return (
    <section className="stack">
      <h2>Отзыв</h2>
      <p className="muted">Публикация возможна после проведённого занятия с этим преподавателем.</p>
      <form className="stack" onSubmit={onSubmit}>
        <fieldset>
          <legend>Оценка</legend>
          {[1, 2, 3, 4, 5].map((score) => (
            <label key={score} className="check">
              <input type="radio" name="rating" value={score} checked={rating === score} onChange={() => setRating(score)} />
              {score}
            </label>
          ))}
        </fieldset>
        <label>
          Текст
          <textarea value={text} onChange={(event) => setText(event.target.value)} rows={5} maxLength={4000} required />
        </label>
        <button type="submit" className="button primary" disabled={pending || !text.trim()}>Опубликовать отзыв</button>
      </form>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
