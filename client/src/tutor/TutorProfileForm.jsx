import { useEffect, useState } from 'react';
import { uploadAvatar } from '../api/avatar.js';
import { buildTutorProfilePayload, tutorFormState } from './tutorProfilePayload.js';
import { errorText } from '../format.js';
import { FORMAT_LABEL, LESSON_FORMATS } from '../labels.js';

function hasId(list, id) {
  return list.map(Number).includes(Number(id));
}

function toggleId(list, id) {
  const numeric = Number(id);
  const current = list.map(Number);
  return current.includes(numeric) ? current.filter((item) => item !== numeric) : [...current, numeric];
}

export function TutorProfileForm({
  initial = null,
  subjects = [],
  cities = [],
  metroStations = [],
  categories = [],
  onSubmit,
}) {
  const [form, setForm] = useState(() => tutorFormState(initial));
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [avatarPending, setAvatarPending] = useState(false);
  const initialKey = JSON.stringify(tutorFormState(initial));

  useEffect(() => {
    setForm(tutorFormState(initial));
  }, [initialKey]);

  const metros = metroStations.filter(
    (station) => !form.city_id || String(station.city_id) === String(form.city_id),
  );

  function setField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  function changeCity(cityId) {
    setForm((current) => ({
      ...current,
      city_id: cityId,
      metro_station_ids: current.metro_station_ids.filter((id) => {
        const station = metroStations.find((item) => item.id === id);
        return station && String(station.city_id) === String(cityId);
      }),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const payload = buildTutorProfilePayload(form);
    if (!payload.full_name || payload.full_name.length < 2) {
      setError('Укажите имя');
      return;
    }
    if (!payload.bio) {
      setError('Заполните текст о себе');
      return;
    }
    if (form.price_per_hour === '' || !Number.isFinite(payload.price_per_hour) || payload.price_per_hour < 0) {
      setError('Укажите ориентир цены');
      return;
    }
    if (form.experience_years === '' || !Number.isInteger(payload.experience_years) || payload.experience_years < 0) {
      setError('Укажите стаж в полных годах');
      return;
    }
    if (!payload.city_id) {
      setError('Выберите город');
      return;
    }
    if (!payload.subject_ids.length) {
      setError('Выберите хотя бы один предмет');
      return;
    }
    if (!payload.formats.length) {
      setError('Выберите хотя бы один формат');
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

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <label>
        ФИО
        <input value={form.full_name} onChange={(event) => setField('full_name', event.target.value)} maxLength={200} />
      </label>
      <label>
        Телефон
        <input value={form.phone} onChange={(event) => setField('phone', event.target.value)} placeholder="+79991234567" />
      </label>
      <label>
        О себе
        <textarea value={form.bio} onChange={(event) => setField('bio', event.target.value)} rows={5} maxLength={5000} />
      </label>
      <label>
        Ориентир цены за час
        <input
          type="number"
          min="0"
          step="0.01"
          value={form.price_per_hour}
          onChange={(event) => setField('price_per_hour', event.target.value)}
        />
      </label>
      <p className="muted">Цифра видна в каталоге как ориентир. Оплаты на платформе нет.</p>
      <label>
        Стаж, лет
        <input
          type="number"
          min="0"
          max="80"
          step="1"
          value={form.experience_years}
          onChange={(event) => setField('experience_years', event.target.value)}
        />
      </label>
      <label>
        Город
        <select value={form.city_id === '' || form.city_id == null ? '' : String(form.city_id)} onChange={(event) => changeCity(event.target.value)}>
          <option value="">Выберите город</option>
          {cities.map((city) => (
            <option key={city.id} value={city.id}>{city.name}</option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Предметы</legend>
        {subjects.length === 0 ? <p className="muted">Список пуст</p> : subjects.map((subject) => (
          <label key={subject.id} className="check">
            <input
              type="checkbox"
              name="subject_ids"
              value={subject.id}
              checked={hasId(form.subject_ids, subject.id)}
              onChange={() => setField('subject_ids', toggleId(form.subject_ids, subject.id))}
            />
            {subject.name}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Форматы</legend>
        {LESSON_FORMATS.map((format) => (
          <label key={format} className="check">
            <input
              type="checkbox"
              name="formats"
              value={format}
              checked={form.formats.includes(format)}
              onChange={() => setField('formats', form.formats.includes(format) ? form.formats.filter((item) => item !== format) : [...form.formats, format])}
            />
            {FORMAT_LABEL[format]}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Станции метро</legend>
        {metros.length === 0 ? <p className="muted">Для выбранного города станций нет</p> : metros.map((station) => (
          <label key={station.id} className="check">
            <input
              type="checkbox"
              name="metro_station_ids"
              value={station.id}
              checked={hasId(form.metro_station_ids, station.id)}
              onChange={() => setField('metro_station_ids', toggleId(form.metro_station_ids, station.id))}
            />
            {station.name}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Категории подготовки</legend>
        {categories.length === 0 ? <p className="muted">Список пуст</p> : categories.map((category) => (
          <label key={category.id} className="check">
            <input
              type="checkbox"
              name="category_ids"
              value={category.id}
              checked={hasId(form.category_ids, category.id)}
              onChange={() => setField('category_ids', toggleId(form.category_ids, category.id))}
            />
            {category.name}
          </label>
        ))}
      </fieldset>
      <div className="avatar-block">
        <span>Фото профиля</span>
        <div className="avatar-field">
          {form.photo_url
            ? <img className="avatar large" src={form.photo_url} alt="" />
            : <div className="avatar large" aria-hidden="true">{(form.full_name || '?').trim().slice(0, 1).toUpperCase()}</div>}
          <label className="file-picker">
            <input
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              aria-label="Фото профиля"
              disabled={avatarPending}
              onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              setError('');
              setAvatarPending(true);
              try {
                const me = await uploadAvatar(file);
                setField('photo_url', me.tutor_profile?.photo_url || me.avatar_url || '');
              } catch (err) {
                setError(errorText(err));
              } finally {
                setAvatarPending(false);
              }
            }}
            />
            <span className="button">{avatarPending ? 'Загрузка…' : 'Выбрать фото'}</span>
          </label>
        </div>
      </div>
      {avatarPending ? <p className="muted">Загрузка фото…</p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
      <button type="submit" className="button primary" disabled={pending}>
        {pending ? 'Сохранение…' : 'Сохранить'}
      </button>
    </form>
  );
}

export { buildTutorProfilePayload } from './tutorProfilePayload.js';
export default TutorProfileForm;
