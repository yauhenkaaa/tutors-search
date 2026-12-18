import { useEffect, useState } from 'react';
import { api, toQuery } from '../../api/client.js';
import { ErrorNote, LoadMoreButton } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';
import { ROLE_LABEL } from '../../labels.js';

export default function OwnerAuditPage() {
  const [filters, setFilters] = useState({
    actor_id: '',
    action: '',
    entity_type: '',
    from: '',
    to: '',
  });
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [query, setQuery] = useState({});

  useEffect(() => {
    let live = true;
    setLoading(true);
    api(`/owner/audit-log${toQuery({ ...query, limit: 30 })}`)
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
  }, [query]);

  function onSubmit(event) {
    event.preventDefault();
    setError('');
    const next = {};
    if (filters.actor_id) next.actor_id = filters.actor_id;
    if (filters.action.trim()) next.action = filters.action.trim();
    if (filters.entity_type.trim()) next.entity_type = filters.entity_type.trim();
    if (filters.from) next.from = new Date(filters.from).toISOString();
    if (filters.to) next.to = new Date(filters.to).toISOString();
    setQuery(next);
  }

  async function showMore() {
    setLoadingMore(true);
    try {
      const data = await api(`/owner/audit-log${toQuery({ ...query, cursor, limit: 30 })}`);
      setItems((current) => [...current, ...(data.items || [])]);
      setCursor(data.next_cursor);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="stack">
      <h2>Журнал аудита</h2>
      <p className="muted">Только чтение. Записи нельзя изменить или удалить из кабинета.</p>
      <form className="filters" onSubmit={onSubmit}>
        <label>
          Исполнитель
          <input value={filters.actor_id} onChange={(event) => setFilters({ ...filters, actor_id: event.target.value })} inputMode="numeric" />
        </label>
        <label>
          Действие
          <input value={filters.action} onChange={(event) => setFilters({ ...filters, action: event.target.value })} />
        </label>
        <label>
          Тип сущности
          <input value={filters.entity_type} onChange={(event) => setFilters({ ...filters, entity_type: event.target.value })} />
        </label>
        <label>
          С
          <input type="datetime-local" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} />
        </label>
        <label>
          До
          <input type="datetime-local" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} />
        </label>
        <button type="submit" className="button primary">Применить</button>
      </form>
      {loading ? <p className="muted">Загрузка…</p> : null}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Время</th>
              <th>Кто</th>
              <th>Действие</th>
              <th>Объект</th>
              <th>Успех</th>
            </tr>
          </thead>
          <tbody>
            {items.map((entry) => (
              <tr key={entry.id}>
                <td>{formatWhen(entry.created_at)}</td>
                <td>{entry.actor_id ?? '—'}{entry.actor_role ? ` · ${ROLE_LABEL[entry.actor_role] || entry.actor_role}` : ''}</td>
                <td>{entry.action}</td>
                <td>{entry.entity_type || '—'}{entry.entity_id ? ` #${entry.entity_id}` : ''}</td>
                <td>{entry.success ? 'да' : 'нет'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!loading && items.length === 0 ? <p>Записей нет.</p> : null}
      <LoadMoreButton visible={Boolean(cursor)} pending={loadingMore} onClick={showMore} />
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
