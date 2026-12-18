import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, toQuery } from '../api/client.js';
import { TutorMap } from '../components/TutorMap.jsx';
import { ErrorNote, LoadMoreButton, PriceHint } from '../components/ui.jsx';
import { errorText, yearsLabel } from '../format.js';
import { FORMAT_LABEL, SORT_LABEL } from '../labels.js';

const FILTER_KEYS = ['subject_id', 'city_id', 'min_price', 'max_price', 'min_experience', 'format', 'sort_by'];

function filtersFromParams(params) {
  const filters = {};
  FILTER_KEYS.forEach((key) => {
    const value = params.get(key);
    if (value) filters[key] = value;
  });
  return filters;
}

export default function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const [subjects, setSubjects] = useState([]);
  const [cities, setCities] = useState([]);
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const queryKey = FILTER_KEYS.map((key) => params.get(key) || '').join('|');

  useEffect(() => {
    let live = true;
    Promise.all([api('/dictionaries/subjects'), api('/dictionaries/cities')])
      .then(([subjectRows, cityRows]) => {
        if (!live) return;
        setSubjects(subjectRows || []);
        setCities(cityRows || []);
      })
      .catch((err) => {
        if (live) setError(errorText(err));
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    api(`/tutors/search${toQuery({ ...filtersFromParams(params), limit: 20 })}`)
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
  }, [queryKey]);

  const selectCity = useCallback((cityId) => {
    const next = {};
    FILTER_KEYS.forEach((key) => {
      const value = params.get(key);
      if (value) next[key] = value;
    });
    next.city_id = String(cityId);
    setParams(next);
  }, [params, setParams]);

  function onSubmit(event) {
    event.preventDefault();
    const data = new FormData(event.target);
    const next = {};
    FILTER_KEYS.forEach((key) => {
      const value = String(data.get(key) || '').trim();
      if (value) next[key] = value;
    });
    setParams(next);
  }

  async function showMore() {
    setLoadingMore(true);
    setError('');
    try {
      const data = await api(`/tutors/search${toQuery({ ...filtersFromParams(params), cursor, limit: 20 })}`);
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
      <header className="page-header">
        <h1>Каталог репетиторов</h1>
        <p className="lead">Фильтры сравнивают ориентир цены, город, предмет, стаж и формат. Это не оформление заказа.</p>
      </header>
      <TutorMap
        cities={cities}
        tutors={items}
        selectedCityId={params.get('city_id')}
        onSelectCity={selectCity}
      />
      <p className="muted">На карте города Беларуси. Нажмите на город, чтобы оставить в каталоге только его репетиторов.</p>
      <div className="catalog">
        <form className="card filters" onSubmit={onSubmit} key={queryKey}>
          <label>
            Предмет
            <select name="subject_id" defaultValue={params.get('subject_id') || ''}>
              <option value="">Любой</option>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </label>
          <label>
            Город
            <select name="city_id" defaultValue={params.get('city_id') || ''}>
              <option value="">Любой</option>
              {cities.map((city) => <option key={city.id} value={city.id}>{city.name}</option>)}
            </select>
          </label>
          <label>
            Ориентир цены от
            <input name="min_price" type="number" min="0" step="0.01" defaultValue={params.get('min_price') || ''} />
          </label>
          <label>
            Ориентир цены до
            <input name="max_price" type="number" min="0" step="0.01" defaultValue={params.get('max_price') || ''} />
          </label>
          <label>
            Стаж от, лет
            <input name="min_experience" type="number" min="0" max="80" step="1" defaultValue={params.get('min_experience') || ''} />
          </label>
          <label>
            Формат
            <select name="format" defaultValue={params.get('format') || ''}>
              <option value="">Любой</option>
              <option value="online">Онлайн</option>
              <option value="offline">Очно</option>
              <option value="at_tutor">У преподавателя</option>
              <option value="at_student">У ученика</option>
            </select>
          </label>
          <label>
            Сортировка
            <select name="sort_by" defaultValue={params.get('sort_by') || 'rating_desc'}>
              {Object.entries(SORT_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button type="submit" className="button primary">Найти</button>
        </form>
        <div className="stack">
          {loading ? <p className="muted">Загрузка каталога…</p> : null}
          {!loading && items.length === 0 ? (
            <div className="card stack">
              <p>Никого не нашли.</p>
              <button type="button" className="button" onClick={() => setParams({})}>Сбросить фильтры</button>
            </div>
          ) : null}
          <div className="card-list">
            {items.map((tutor) => (
              <article key={tutor.id} className="card tutor-card">
                <div className="tutor-head">
                  {tutor.photo_url
                    ? <img className="avatar" src={tutor.photo_url} alt="" />
                    : <div className="avatar" aria-hidden="true">{tutor.full_name.slice(0, 1)}</div>}
                  <div>
                    <h2><Link to={`/tutors/${tutor.id}`}>{tutor.full_name}</Link></h2>
                    <p className="muted">{tutor.city?.name}</p>
                  </div>
                  <PriceHint value={tutor.price_per_hour} />
                </div>
                <p>{(tutor.subjects || []).map((subject) => subject.name).join(', ') || 'Предметы не указаны'}</p>
                <p className="muted">
                  {(tutor.formats || []).map((format) => FORMAT_LABEL[format] || format).join(', ')}
                  {' · '}стаж {yearsLabel(tutor.experience_years)}
                  {' · '}{tutor.rating_avg == null ? 'нет оценок' : `рейтинг ${tutor.rating_avg}`}
                  {' · '}отзывов {tutor.reviews_count}
                </p>
                {tutor.documents_verified ? <p><span className="badge">Документы проверены</span></p> : null}
              </article>
            ))}
          </div>
          <LoadMoreButton visible={Boolean(cursor)} pending={loadingMore} onClick={showMore} />
          <ErrorNote>{error}</ErrorNote>
        </div>
      </div>
    </section>
  );
}
