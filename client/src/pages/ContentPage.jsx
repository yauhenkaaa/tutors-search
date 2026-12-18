import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { ErrorNote, MarkdownText } from '../components/ui.jsx';
import { errorText, formatWhen } from '../format.js';

export default function ContentPage() {
  const { slug } = useParams();
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setPage(null);
    setError('');
    api(`/content/pages/${slug}`)
      .then((data) => {
        if (live) setPage(data);
      })
      .catch((err) => {
        if (live) setError(errorText(err));
      });
    return () => {
      live = false;
    };
  }, [slug]);

  return (
    <article className="stack">
      <p><Link to="/">На главную</Link></p>
      {page ? (
        <>
          <h1>{page.title}</h1>
          <p className="muted">Обновлено {formatWhen(page.updated_at)}</p>
          <MarkdownText text={page.body} />
        </>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </article>
  );
}
