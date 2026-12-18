import { useEffect, useState } from 'react';
import { api, toQuery } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ErrorNote, LoadMoreButton } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';

export default function TutorReviewsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (!user?.id) return undefined;
    let live = true;
    api(`/tutors/${user.id}/reviews?limit=20`)
      .then((data) => {
        if (!live) return;
        setItems(data.items || []);
        setCursor(data.next_cursor);
      })
      .catch((err) => {
        if (live) setError(errorText(err));
      });
    return () => {
      live = false;
    };
  }, [user?.id]);

  async function showMore() {
    setLoadingMore(true);
    try {
      const data = await api(`/tutors/${user.id}/reviews${toQuery({ cursor, limit: 20 })}`);
      setItems((current) => [...current, ...(data.items || [])]);
      setCursor(data.next_cursor);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  }

  function replaceReply(reviewId, reply) {
    setItems((current) => current.map((review) => (
      review.id === reviewId ? { ...review, reply } : review
    )));
  }

  return (
    <section className="stack">
      <h2>Отзывы</h2>
      <p className="muted">На каждый отзыв можно оставить один ответ.</p>
      {items.length === 0 ? <p>Отзывов пока нет или анкета ещё не опубликована.</p> : null}
      {items.map((review) => (
        <article key={review.id} className="card stack">
          <p><strong>{review.author_name}</strong> · {review.rating} из 5</p>
          <p>{review.text}</p>
          <p className="muted">{formatWhen(review.created_at)}</p>
          {review.reply ? <blockquote>Ваш ответ: {review.reply.text}</blockquote> : (
            <ReplyForm reviewId={review.id} onDone={(reply) => replaceReply(review.id, reply)} />
          )}
        </article>
      ))}
      <LoadMoreButton visible={Boolean(cursor)} pending={loadingMore} onClick={showMore} />
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function ReplyForm({ reviewId, onDone }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const reply = await api(`/reviews/${reviewId}/reply`, {
        method: 'POST',
        body: { text: text.trim() },
      });
      onDone(reply);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <label>
        Ответ
        <textarea value={text} onChange={(event) => setText(event.target.value)} rows={3} maxLength={4000} required />
      </label>
      <button type="submit" className="button primary" disabled={pending || !text.trim()}>Ответить</button>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}
