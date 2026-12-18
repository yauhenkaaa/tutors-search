import { useAuth } from '../auth/AuthContext.jsx';
import { DeleteAccount } from '../components/DeleteAccount.jsx';
import { ROLE_LABEL } from '../labels.js';

export default function AccountProfilePage() {
  const { user } = useAuth();

  return (
    <section className="stack">
      <h2>Профиль</h2>
      <div className="card narrow-panel stack">
        <p>{user?.full_name}</p>
        <p className="muted">{user?.email}</p>
        <p>{ROLE_LABEL[user?.role] || user?.role}</p>
        <DeleteAccount />
      </div>
    </section>
  );
}
