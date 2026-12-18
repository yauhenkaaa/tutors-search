import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { ErrorNote } from '../../components/ui.jsx';
import { errorText } from '../../format.js';
import { ROLE_LABEL, USER_STATUS } from '../../labels.js';

export default function AdminUsersPage() {
  const [params] = useSearchParams();
  const [userId, setUserId] = useState(params.get('userId') || '');
  const [reason, setReason] = useState('');
  const [until, setUntil] = useState('');
  const [unblockReason, setUnblockReason] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function block(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const body = { reason: reason.trim() };
      if (until) body.blocked_until = new Date(until).toISOString();
      const data = await api(`/admin/users/${userId}/block`, { method: 'POST', body });
      setResult(data);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  async function unblock(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const body = unblockReason.trim() ? { reason: unblockReason.trim() } : {};
      const data = await api(`/admin/users/${userId}/unblock`, { method: 'POST', body });
      setResult(data);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="stack">
      <h2>Блокировка пользователей</h2>
      <p className="muted">Администратор блокирует учеников и преподавателей. Владелец не блокирует себя и другого владельца.</p>
      <form className="stack" onSubmit={block}>
        <label>
          Идентификатор пользователя
          <input value={userId} onChange={(event) => setUserId(event.target.value)} inputMode="numeric" required />
        </label>
        <label>
          Причина
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={1000} required />
        </label>
        <label>
          Блокировка до
          <input type="datetime-local" value={until} onChange={(event) => setUntil(event.target.value)} />
        </label>
        <button type="submit" className="button danger" disabled={pending}>Заблокировать</button>
      </form>
      <form className="stack" onSubmit={unblock}>
        <label>
          Комментарий к разблокировке
          <input value={unblockReason} onChange={(event) => setUnblockReason(event.target.value)} maxLength={1000} />
        </label>
        <button type="submit" className="button" disabled={pending || !userId}>Снять блокировку</button>
      </form>
      {result ? (
        <p className="notice">
          {result.full_name} · {ROLE_LABEL[result.role] || result.role} · {USER_STATUS[result.status] || result.status}
        </p>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
