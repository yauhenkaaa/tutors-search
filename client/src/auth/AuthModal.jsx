import { useState } from 'react';
import { useOptionalAuth } from './AuthContext.jsx';
import { errorText } from '../format.js';

export function AuthModal({ onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Вход"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2>Вход и регистрация</h2>
          <button type="button" className="button ghost" onClick={onClose}>Закрыть</button>
        </div>
        <AuthForm onDone={onClose} />
      </div>
    </div>
  );
}

export function AuthForm({ onDone }) {
  const auth = useOptionalAuth();
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({
    email: '',
    password: '',
    full_name: '',
    phone: '',
    role: 'STUDENT',
  });

  function update(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    if (!auth) return;
    setPending(true);
    try {
      if (mode === 'login') {
        await auth.login(form.email.trim(), form.password);
      } else {
        const payload = {
          email: form.email.trim(),
          password: form.password,
          full_name: form.full_name.trim(),
          role: form.role,
        };
        if (form.phone.trim()) payload.phone = form.phone.trim();
        await auth.register(payload);
      }
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <div className="segmented" role="tablist" aria-label="Способ входа">
        <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Вход</button>
        <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Регистрация</button>
      </div>
      {mode === 'register' ? (
        <>
          <label>
            Имя
            <input name="full_name" value={form.full_name} onChange={update} autoComplete="name" minLength={2} maxLength={200} required />
          </label>
          <fieldset>
            <legend>Роль</legend>
            <label className="check">
              <input type="radio" name="role" value="STUDENT" checked={form.role === 'STUDENT'} onChange={update} />
              Ученик
            </label>
            <label className="check">
              <input type="radio" name="role" value="TUTOR" checked={form.role === 'TUTOR'} onChange={update} />
              Преподаватель
            </label>
          </fieldset>
          <label>
            Телефон
            <input name="phone" value={form.phone} onChange={update} autoComplete="tel" placeholder="+79991234567" />
          </label>
        </>
      ) : null}
      <label>
        Электронная почта
        <input name="email" type="email" value={form.email} onChange={update} autoComplete="email" required />
      </label>
      <label>
        Пароль
        <input name="password" type="password" value={form.password} onChange={update} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} maxLength={128} required />
      </label>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <button type="submit" className="button primary" disabled={pending}>
        {pending ? 'Подождите…' : mode === 'login' ? 'Войти' : 'Создать учётную запись'}
      </button>
    </form>
  );
}
