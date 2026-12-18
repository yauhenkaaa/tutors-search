import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { api } from '../../api/client.js';
import { DeleteAccount } from '../../components/DeleteAccount.jsx';
import StudentProfileForm from '../../student/StudentProfileForm.jsx';

export default function StudentProfilePage() {
  const { user, reloadMe } = useAuth();
  const [saved, setSaved] = useState('');
  const profile = user?.student_profile;
  const initial = {
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    goals: profile?.goals || '',
    study_level: profile?.study_level || '',
  };

  return (
    <section className="stack">
      <h2>Профиль</h2>
      <p className="muted">{user?.email}</p>
      <div className="card narrow-panel stack">
        <StudentProfileForm
          initial={initial}
          avatarUrl={user?.avatar_url || ''}
          onAvatar={async () => {
            await reloadMe();
            setSaved('Фото сохранено');
          }}
          onSubmit={async (payload) => {
            await api('/student/profile', { method: 'PATCH', body: payload });
            await reloadMe();
            setSaved('Профиль сохранён');
          }}
        />
        <DeleteAccount />
      </div>
      {saved ? <p className="notice">{saved}</p> : null}
    </section>
  );
}
