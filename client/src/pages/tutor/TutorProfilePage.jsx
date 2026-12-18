import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ErrorNote } from '../../components/ui.jsx';
import { DeleteAccount } from '../../components/DeleteAccount.jsx';
import TutorProfileForm from '../../tutor/TutorProfileForm.jsx';
import { errorText } from '../../format.js';
import { TUTOR_STATUS } from '../../labels.js';

export default function TutorProfilePage() {
  const { user, reloadMe } = useAuth();
  const [subjects, setSubjects] = useState([]);
  const [cities, setCities] = useState([]);
  const [metros, setMetros] = useState([]);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const profile = user?.tutor_profile;

  useEffect(() => {
    let live = true;
    Promise.all([
      api('/dictionaries/subjects'),
      api('/dictionaries/cities'),
      api('/dictionaries/metro-stations'),
      api('/dictionaries/categories'),
    ]).then(([subjectRows, cityRows, metroRows, categoryRows]) => {
      if (!live) return;
      setSubjects(subjectRows || []);
      setCities(cityRows || []);
      setMetros(metroRows || []);
      setCategories(categoryRows || []);
    }).catch((err) => {
      if (live) setError(errorText(err));
    });
    return () => {
      live = false;
    };
  }, []);

  const initial = {
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    bio: profile?.bio || '',
    price_per_hour: profile?.price_per_hour ?? '',
    experience_years: profile?.experience_years ?? '',
    city_id: profile?.city_id || '',
    subject_ids: profile?.subject_ids || [],
    formats: profile?.formats || [],
    metro_station_ids: profile?.metro_station_ids || [],
    category_ids: profile?.category_ids || [],
    photo_url: profile?.photo_url || '',
  };

  return (
    <section className="stack">
      <h2>Анкета</h2>
      <p className="muted">{user?.email}</p>
      {profile?.status ? (
        <p className="notice">
          Статус модерации: {TUTOR_STATUS[profile.status] || profile.status}.
          {profile.rejection_reason ? ` Причина: ${profile.rejection_reason}` : ''}
          {' '}Поле статуса в анкету не отправляется.
        </p>
      ) : (
        <p className="muted">После первого сохранения анкета уходит на модерацию.</p>
      )}
      <div className="card narrow-panel stack">
        <TutorProfileForm
          initial={initial}
          subjects={subjects}
          cities={cities}
          metroStations={metros}
          categories={categories}
          onSubmit={async (payload) => {
            await api('/tutor/profile', { method: 'PUT', body: payload });
            const me = await reloadMe();
            const status = me?.tutor_profile?.status;
            setSaved(status ? `Анкета сохранена. Статус: ${TUTOR_STATUS[status] || status}.` : 'Анкета сохранена.');
          }}
        />
        <DeleteAccount />
      </div>
      {saved ? <p className="notice">{saved}</p> : null}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
