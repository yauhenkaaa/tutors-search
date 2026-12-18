import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, toQuery } from '../../api/client.js';
import { ErrorNote, LoadMoreButton, PriceHint } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';
import { DOC_STATUS, FORMAT_LABEL, TUTOR_STATUS } from '../../labels.js';

const STATUSES = ['ON_MODERATION', 'DRAFT', 'APPROVED', 'REJECTED'];

export default function AdminTutorsPage() {
  const [status, setStatus] = useState('ON_MODERATION');
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  async function fetchPage(nextCursor, replace) {
    const data = await api(`/admin/tutors${toQuery({ status, cursor: nextCursor, limit: 20 })}`);
    setItems((current) => (replace ? data.items || [] : [...current, ...(data.items || [])]));
    setCursor(data.next_cursor);
  }

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    api(`/admin/tutors${toQuery({ status, limit: 20 })}`)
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

  async function refresh() {
    setError('');
    try {
      await fetchPage(null, true);
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function showMore() {
    setLoadingMore(true);
    try {
      await fetchPage(cursor, false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="stack">
      <h2>Очередь анкет</h2>
      <label>
        Статус
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          {STATUSES.map((value) => <option key={value} value={value}>{TUTOR_STATUS[value]}</option>)}
        </select>
      </label>
      {loading ? <p className="muted">Загрузка…</p> : null}
      {!loading && items.length === 0 ? <p>Анкет нет.</p> : null}
      {items.map((tutor) => <TutorModeration key={tutor.id} tutor={tutor} onChanged={refresh} />)}
      <LoadMoreButton visible={Boolean(cursor)} pending={loadingMore} onClick={showMore} />
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function TutorModeration({ tutor, onChanged }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function moderate(body) {
    setPending(true);
    setError('');
    try {
      await api(`/admin/tutors/${tutor.id}`, { method: 'PATCH', body });
      await onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  async function moderateDocument(id, body) {
    setPending(true);
    setError('');
    try {
      await api(`/admin/documents/${id}`, { method: 'PATCH', body });
      await onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="card stack">
      <h3>{tutor.full_name}</h3>
      <p>{tutor.email}{tutor.phone ? ` · ${tutor.phone}` : ''}</p>
      <p>Статус: {TUTOR_STATUS[tutor.status] || tutor.status}{tutor.rejection_reason ? ` · ${tutor.rejection_reason}` : ''}</p>
      <p>{tutor.bio}</p>
      <p>{tutor.city?.name} · {(tutor.subjects || []).map((subject) => subject.name).join(', ')}</p>
      <p>{(tutor.formats || []).map((format) => FORMAT_LABEL[format] || format).join(', ')}</p>
      <p>Стаж: {tutor.experience_years} · рейтинг: {tutor.rating_avg ?? 'нет'} · отзывов: {tutor.reviews_count}</p>
      <PriceHint value={tutor.price_per_hour} />
      <p className="muted">Создана {formatWhen(tutor.created_at)}. Документы проверены: {tutor.documents_verified ? 'да' : 'нет'}.</p>
      <div className="row">
        <button type="button" className="button primary" disabled={pending} onClick={() => moderate({ status: 'APPROVED' })}>
          Одобрить
        </button>
      </div>
      <label>
        Причина отклонения анкеты
        <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} maxLength={2000} />
      </label>
      <button
        type="button"
        className="button danger"
        disabled={pending || !reason.trim()}
        onClick={() => moderate({ status: 'REJECTED', rejection_reason: reason.trim() })}
      >
        Отклонить анкету
      </button>
      <h4>Документы</h4>
      {(tutor.documents || []).length === 0 ? <p className="muted">Файлов нет.</p> : tutor.documents.map((document) => (
        <DocumentRow key={document.id} document={document} pending={pending} onModerate={moderateDocument} />
      ))}
      <p><Link to={`/admin/users?userId=${tutor.id}`}>Блокировка пользователя</Link></p>
      <ErrorNote>{error}</ErrorNote>
    </article>
  );
}

function DocumentRow({ document, pending, onModerate }) {
  const [reason, setReason] = useState('');
  return (
    <div className="stack document-row">
      <p>
        {document.original_filename} · {DOC_STATUS[document.status] || document.status}
        {document.download_url ? <> · <a href={document.download_url}>Открыть</a></> : null}
      </p>
      {document.rejection_reason ? <p>Причина: {document.rejection_reason}</p> : null}
      <div className="row">
        <button type="button" className="button" disabled={pending} onClick={() => onModerate(document.id, { status: 'VERIFIED' })}>
          Подтвердить документ
        </button>
      </div>
      <label>
        Причина отклонения документа
        <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={2000} />
      </label>
      <button
        type="button"
        className="button danger"
        disabled={pending || !reason.trim()}
        onClick={() => onModerate(document.id, { status: 'REJECTED', rejection_reason: reason.trim() })}
      >
        Отклонить документ
      </button>
    </div>
  );
}
