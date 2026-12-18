import { useEffect, useState } from 'react';
import { uploadAvatar } from '../api/avatar.js';
import { buildStudentProfilePayload, studentFormState } from './studentProfilePayload.js';
import { errorText } from '../format.js';

export function StudentProfileForm({ initial = null, avatarUrl = '', onSubmit, onAvatar }) {
  const [form, setForm] = useState(() => studentFormState(initial));
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [avatarPending, setAvatarPending] = useState(false);
  const initialKey = JSON.stringify(studentFormState(initial));

  useEffect(() => {
    setForm(studentFormState(initial));
  }, [initialKey]);

  function update(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const payload = buildStudentProfilePayload(form);
    if (!payload.full_name || payload.full_name.length < 2) {
      setError('Укажите имя');
      return;
    }
    setPending(true);
    try {
      await onSubmit?.(payload);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  async function onAvatarChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setAvatarPending(true);
    try {
      const me = await uploadAvatar(file);
      await onAvatar?.(me);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setAvatarPending(false);
    }
  }

  const letter = (form.full_name || '?').trim().slice(0, 1).toUpperCase();

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <div className="avatar-block">
        <span>Фото профиля</span>
        <div className="avatar-field">
          {avatarUrl
            ? <img className="avatar large" src={avatarUrl} alt="" />
            : <div className="avatar large" aria-hidden="true">{letter}</div>}
          <label className="file-picker">
            <input
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              aria-label="Фото профиля"
              onChange={onAvatarChange}
              disabled={avatarPending}
            />
            <span className="button">{avatarPending ? 'Загрузка…' : 'Выбрать фото'}</span>
          </label>
        </div>
      </div>
      {avatarPending ? <p className="muted">Загрузка фото…</p> : null}
      <label>
        Имя
        <input name="full_name" value={form.full_name} onChange={update} maxLength={200} />
      </label>
      <label>
        Телефон
        <input name="phone" value={form.phone} onChange={update} placeholder="+79991234567" />
      </label>
      <label>
        Цели
        <textarea name="goals" value={form.goals} onChange={update} rows={4} maxLength={2000} />
      </label>
      <label>
        Уровень подготовки
        <input name="study_level" value={form.study_level} onChange={update} maxLength={200} placeholder="Класс или курс" />
      </label>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <button type="submit" className="button primary" disabled={pending}>
        {pending ? 'Сохранение…' : 'Сохранить'}
      </button>
    </form>
  );
}

export { buildStudentProfilePayload } from './studentProfilePayload.js';
export default StudentProfileForm;
