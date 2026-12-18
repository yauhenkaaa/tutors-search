import { useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorNote } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';
import { USER_STATUS } from '../../labels.js';

export default function OwnerAdminsPage() {
  const [created, setCreated] = useState([]);
  const [updated, setUpdated] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  return (
    <section className="stack">
      <h2>Администраторы</h2>
      <p className="muted">Новая учётная запись сразу получает роль администратора. Роль в запросе не передаётся.</p>
      <CreateAdmin onCreated={(account) => setCreated((current) => [account, ...current])} onError={setError} onNotice={setNotice} />
      {created.length ? (
        <ul className="plain-list">
          {created.map((account) => (
            <li key={account.id} className="card">
              <p>id {account.id} · {account.full_name}</p>
              <p>{account.email} · {USER_STATUS[account.status] || account.status}</p>
              <p className="muted">{formatWhen(account.created_at)}</p>
            </li>
          ))}
        </ul>
      ) : null}
      <UpdateAdmin onUpdated={setUpdated} onError={setError} onNotice={setNotice} />
      {updated ? <p className="notice">{updated.full_name}: {USER_STATUS[updated.status] || updated.status}</p> : null}
      <DeleteAdmin onError={setError} onNotice={setNotice} />
      {notice ? <p className="notice">{notice}</p> : null}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function CreateAdmin({ onCreated, onError, onNotice }) {
  const [form, setForm] = useState({ email: '', password: '', full_name: '', phone: '' });
  const [pending, setPending] = useState(false);

  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    onError('');
    onNotice('');
    try {
      const body = {
        email: form.email.trim(),
        password: form.password,
        full_name: form.full_name.trim(),
      };
      if (form.phone.trim()) body.phone = form.phone.trim();
      const account = await api('/owner/admins', { method: 'POST', body });
      onCreated(account);
      onNotice('Администратор создан');
      setForm({ email: '', password: '', full_name: '', phone: '' });
    } catch (err) {
      onError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="card stack" onSubmit={onSubmit}>
      <h3>Новый администратор</h3>
      <label>
        Имя
        <input name="full_name" value={form.full_name} onChange={update} required minLength={2} maxLength={200} />
      </label>
      <label>
        Электронная почта
        <input name="email" type="email" value={form.email} onChange={update} required />
      </label>
      <label>
        Пароль
        <input name="password" type="password" value={form.password} onChange={update} required minLength={8} maxLength={128} />
      </label>
      <label>
        Телефон
        <input name="phone" value={form.phone} onChange={update} placeholder="+79991234567" />
      </label>
      <button type="submit" className="button primary" disabled={pending}>Создать</button>
    </form>
  );
}

function buildAdminUpdatePayload(values) {
  const payload = {};
  if (values.full_name.trim()) payload.full_name = values.full_name.trim();
  if (values.phone.trim()) payload.phone = values.phone.trim();
  if (values.status) payload.status = values.status;
  if (values.password) payload.password = values.password;
  return payload;
}

function UpdateAdmin({ onUpdated, onError, onNotice }) {
  const [form, setForm] = useState({ id: '', full_name: '', phone: '', status: '', password: '' });
  const [pending, setPending] = useState(false);

  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    const payload = buildAdminUpdatePayload(form);
    if (!Object.keys(payload).length) {
      onError('Укажите, что изменить');
      return;
    }
    setPending(true);
    onError('');
    onNotice('');
    try {
      const account = await api(`/owner/admins/${form.id}`, { method: 'PATCH', body: payload });
      onUpdated(account);
      onNotice('Администратор обновлён');
    } catch (err) {
      onError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="card stack" onSubmit={onSubmit}>
      <h3>Изменить администратора</h3>
      <label>
        Идентификатор
        <input name="id" value={form.id} onChange={update} inputMode="numeric" required />
      </label>
      <label>
        Имя
        <input name="full_name" value={form.full_name} onChange={update} maxLength={200} />
      </label>
      <label>
        Телефон
        <input name="phone" value={form.phone} onChange={update} placeholder="+79991234567" />
      </label>
      <label>
        Статус учётной записи
        <select name="status" value={form.status} onChange={update}>
          <option value="">Не менять</option>
          <option value="ACTIVE">Активен</option>
          <option value="BLOCKED">Заблокирован</option>
        </select>
      </label>
      <label>
        Новый пароль
        <input name="password" type="password" value={form.password} onChange={update} minLength={8} maxLength={128} />
      </label>
      <button type="submit" className="button" disabled={pending}>Сохранить</button>
    </form>
  );
}

function DeleteAdmin({ onError, onNotice }) {
  const [id, setId] = useState('');
  const [pending, setPending] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    onError('');
    onNotice('');
    try {
      await api(`/owner/admins/${id}`, { method: 'DELETE' });
      onNotice('Права администратора отозваны, сессии закрыты');
      setId('');
    } catch (err) {
      onError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="card row" onSubmit={onSubmit}>
      <label>
        Отозвать права, id
        <input value={id} onChange={(event) => setId(event.target.value)} inputMode="numeric" required />
      </label>
      <button type="submit" className="button danger" disabled={pending}>Отозвать</button>
    </form>
  );
}
