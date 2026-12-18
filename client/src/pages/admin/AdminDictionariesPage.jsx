import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorNote } from '../../components/ui.jsx';
import { errorText } from '../../format.js';

const KINDS = [
  ['subjects', 'Предметы', '/dictionaries/subjects'],
  ['cities', 'Города', '/dictionaries/cities'],
  ['metro-stations', 'Станции метро', '/dictionaries/metro-stations'],
  ['categories', 'Категории', '/dictionaries/categories'],
];

export default function AdminDictionariesPage() {
  const [kind, setKind] = useState('subjects');
  const [items, setItems] = useState([]);
  const [cities, setCities] = useState([]);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [cityId, setCityId] = useState('');

  async function load(selectedKind = kind) {
    const selected = KINDS.find((item) => item[0] === selectedKind);
    const rows = await api(selected[2]);
    if (selectedKind === 'metro-stations') {
      const cityRows = await api('/dictionaries/cities');
      setCities(cityRows || []);
    }
    setItems(rows || []);
  }

  useEffect(() => {
    let live = true;
    setError('');
    setItems([]);
    setName('');
    setCityId('');
    load(kind).catch((err) => {
      if (live) setError(errorText(err));
    });
    return () => {
      live = false;
    };
  }, [kind]);

  function chooseKind(next) {
    setKind(next);
    setItems([]);
    setName('');
    setCityId('');
  }

  function writeBody() {
    const body = { name: name.trim() };
    if (kind === 'metro-stations') body.city_id = Number(cityId);
    return body;
  }

  async function createItem(event) {
    event.preventDefault();
    setError('');
    try {
      await api(`/admin/dictionaries/${kind}`, { method: 'POST', body: writeBody() });
      setName('');
      setCityId('');
      await load(kind);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <section className="stack">
      <h2>Справочники</h2>
      <div className="segmented" role="tablist" aria-label="Вид справочника">
        {KINDS.map(([value, label]) => (
          <button key={value} type="button" className={kind === value ? 'active' : ''} onClick={() => chooseKind(value)}>
            {label}
          </button>
        ))}
      </div>
      <form className="stack" autoComplete="off" onSubmit={createItem}>
        <label>
          Название
          <input
            name="dictionary-title"
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            required
          />
        </label>
        {kind === 'metro-stations' ? (
          <label>
            Город
            <select
              name="dictionary-place"
              autoComplete="off"
              value={cityId}
              onChange={(event) => setCityId(event.target.value)}
              required
            >
              <option value="">Выберите город</option>
              {cities.map((city) => <option key={city.id} value={String(city.id)}>{city.name}</option>)}
            </select>
          </label>
        ) : null}
        <button type="submit" className="button primary">Добавить</button>
      </form>
      {items.map((item) => (
        <DictionaryRow key={`${kind}-${item.id}`} kind={kind} item={item} cities={cities} onChanged={() => load(kind)} onError={setError} />
      ))}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function DictionaryRow({ kind, item, cities, onChanged, onError }) {
  const [name, setName] = useState(item.name);
  const [cityId, setCityId] = useState(item.city_id == null ? '' : String(item.city_id));
  const [pending, setPending] = useState(false);
  const cityRef = useRef(null);

  useEffect(() => {
    setName(item.name);
    setCityId(item.city_id == null ? '' : String(item.city_id));
  }, [kind, item.id, item.name, item.city_id]);

  useEffect(() => {
    const node = cityRef.current;
    if (!node) return undefined;
    const fix = () => {
      if (node.value !== cityId) node.value = cityId;
    };
    fix();
    const timers = [50, 300, 1000].map((ms) => window.setTimeout(fix, ms));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [cityId, cities]);

  async function save() {
    const body = { name: name.trim() };
    if (kind === 'metro-stations') body.city_id = Number(cityId);
    setPending(true);
    onError('');
    try {
      await api(`/admin/dictionaries/${kind}/${item.id}`, { method: 'PUT', body });
      await onChanged();
    } catch (err) {
      onError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    onError('');
    try {
      await api(`/admin/dictionaries/${kind}/${item.id}`, { method: 'DELETE' });
      await onChanged();
    } catch (err) {
      onError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="card row">
      <label>
        {item.name}
        <input
          name={`dictionary-title-${kind}-${item.id}`}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
          required
        />
      </label>
      {kind === 'metro-stations' ? (
        <label>
          Город
          <select
            ref={cityRef}
            name={`dictionary-place-${kind}-${item.id}`}
            autoComplete="off"
            value={cityId}
            onChange={(event) => setCityId(event.target.value)}
            required
          >
            <option value="">Выберите город</option>
            {cities.map((city) => <option key={city.id} value={String(city.id)}>{city.name}</option>)}
          </select>
        </label>
      ) : null}
      <div className="row-actions">
        <button type="button" className="button" disabled={pending} onClick={save}>Сохранить</button>
        <button type="button" className="button danger" disabled={pending} onClick={remove}>Удалить</button>
      </div>
    </div>
  );
}
