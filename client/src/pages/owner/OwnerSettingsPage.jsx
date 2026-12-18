import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorNote } from '../../components/ui.jsx';
import { errorText } from '../../format.js';

export function buildSettingsPayload(values) {
  return { cancel_before_hours: Number(values.cancel_before_hours) };
}

export default function OwnerSettingsPage() {
  const [hours, setHours] = useState('12');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let live = true;
    api('/owner/settings')
      .then((data) => {
        if (live) setHours(String(data.cancel_before_hours));
      })
      .catch((err) => {
        if (live) setError(errorText(err));
      });
    return () => {
      live = false;
    };
  }, []);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    setNotice('');
    try {
      const saved = await api('/owner/settings', {
        method: 'PUT',
        body: buildSettingsPayload({ cancel_before_hours: hours }),
      });
      setHours(String(saved.cancel_before_hours));
      setNotice('Окно отмены сохранено. Оно применится к новым заявкам. Штрафа нет.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="stack">
      <h2>Правило отмены</h2>
      <p className="muted">Единственная настройка: за сколько часов до начала ученик ещё может отменить заявку.</p>
      <form className="stack" onSubmit={onSubmit}>
        <label>
          Часов до начала
          <input
            type="number"
            min="0"
            max="720"
            step="1"
            value={hours}
            onChange={(event) => setHours(event.target.value)}
            required
          />
        </label>
        <button type="submit" className="button primary" disabled={pending}>Сохранить</button>
      </form>
      {notice ? <p className="notice">{notice}</p> : null}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
