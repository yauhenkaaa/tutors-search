export const TUTOR_INTENT_KEY = 'tutor-intent';

export function saveTutorIntent({ type, tutorId, slotId }) {
  const intent = {
    type,
    tutorId: Number(tutorId),
  };
  if (slotId != null && slotId !== '') intent.slotId = Number(slotId);
  sessionStorage.setItem(TUTOR_INTENT_KEY, JSON.stringify(intent));
  return intent;
}

export function consumeTutorIntent() {
  const raw = sessionStorage.getItem(TUTOR_INTENT_KEY);
  sessionStorage.removeItem(TUTOR_INTENT_KEY);
  if (!raw) return null;
  try {
    const intent = JSON.parse(raw);
    if (!intent || typeof intent !== 'object') return null;
    return intent;
  } catch {
    return null;
  }
}

export function intentLocation(intent) {
  const params = new URLSearchParams();
  params.set('tutorId', String(intent.tutorId));
  if (intent.slotId != null && intent.slotId !== '') {
    params.set('slotId', String(intent.slotId));
  }
  const base = intent.type === 'review'
    ? '/student/review'
    : intent.type === 'chat'
      ? '/student/chat'
      : '/student/book';
  return `${base}?${params.toString()}`;
}
