import { useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { errorText } from '../format.js';

export function DeleteAccount() {
  const { deleteAccount } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    setPending(true);
    setError('');
    try {
      await deleteAccount();
    } catch (err) {
      setError(errorText(err));
      setPending(false);
    }
  }

  return (
    <div className="delete-account">
      {confirming ? (
        <div className="row">
          <p>Удалить профиль безвозвратно?</p>
          <button type="button" className="button danger" onClick={remove} disabled={pending}>
            {pending ? 'Удаление…' : 'Удалить'}
          </button>
          <button type="button" className="button" onClick={() => setConfirming(false)} disabled={pending}>
            Отмена
          </button>
        </div>
      ) : (
        <button type="button" className="button danger" onClick={() => setConfirming(true)}>
          Удалить профиль
        </button>
      )}
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}
