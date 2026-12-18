import { useState } from 'react';
import { AuthModal } from '../auth/AuthModal.jsx';
import { saveTutorIntent } from '../auth/intent.js';

export { TUTOR_INTENT_KEY, saveTutorIntent } from '../auth/intent.js';

export function GuestIntentActions({ tutorId, slotId, user = null, onContinue }) {
  const [open, setOpen] = useState(false);

  if (user && user.role !== 'STUDENT') {
    return <p className="muted">Запись, отзыв и переписка доступны ученикам.</p>;
  }

  function intercept(type) {
    const intent = { type, tutorId, slotId };
    if (!user) {
      saveTutorIntent(intent);
      setOpen(true);
      return;
    }
    onContinue?.(intent);
  }

  return (
    <div className="intent-actions">
      <button type="button" className="button primary" onClick={() => intercept('booking')}>Записаться</button>
      <button type="button" className="button" onClick={() => intercept('review')}>Оставить отзыв</button>
      <button type="button" className="button" onClick={() => intercept('chat')}>Написать</button>
      {open ? <AuthModal onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

export default GuestIntentActions;
