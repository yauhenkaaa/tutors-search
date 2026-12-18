import { useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ErrorNote } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';
import { DOC_STATUS } from '../../labels.js';

const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_SIZE = 10485760;

export default function TutorDocumentsPage() {
  const { user, reloadMe } = useAuth();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const documents = user?.tutor_profile?.documents || [];

  async function onSubmit(event) {
    event.preventDefault();
    const file = event.target.elements.file.files?.[0];
    if (!file) return;
    if (!ALLOWED.includes(file.type)) {
      setError('Нужен файл PDF, JPEG или PNG');
      return;
    }
    if (file.size > MAX_SIZE) {
      setError('Файл больше 10 МБ');
      return;
    }
    setPending(true);
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      await api('/tutor/documents', { method: 'POST', formData: body });
      await reloadMe();
      event.target.reset();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  async function remove(id) {
    setError('');
    try {
      await api(`/tutor/documents/${id}`, { method: 'DELETE' });
      await reloadMe();
    } catch (err) {
      setError(errorText(err));
    }
  }

  if (!user?.tutor_profile) {
    return <p>Сначала сохраните анкету. После этого сюда можно загрузить документы.</p>;
  }

  return (
    <section className="stack">
      <h2>Документы</h2>
      <p className="muted">PDF, JPEG или PNG, не больше 10 МБ. Загрузка и удаление отправляют анкету на модерацию.</p>
      <form className="stack" onSubmit={onSubmit}>
        <label>
          Файл
          <input name="file" type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" />
        </label>
        <button type="submit" className="button primary" disabled={pending}>Загрузить</button>
      </form>
      {documents.length === 0 ? <p>Документов нет.</p> : documents.map((document) => (
        <article key={document.id} className="card">
          <p>{document.original_filename}</p>
          <p className="muted">{DOC_STATUS[document.status] || document.status} · {formatWhen(document.created_at)}</p>
          {document.rejection_reason ? <p>Причина: {document.rejection_reason}</p> : null}
          {document.download_url ? <p><a href={document.download_url}>Скачать</a></p> : null}
          <button type="button" className="button danger" onClick={() => remove(document.id)}>Удалить</button>
        </article>
      ))}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
