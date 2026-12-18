export const BOOKING_STATUS = {
  PENDING: 'Ожидает',
  CONFIRMED: 'Подтверждена',
  REJECTED: 'Отклонена',
  CANCELLED: 'Отменена',
  COMPLETED: 'Проведена',
};

export const TUTOR_STATUS = {
  DRAFT: 'Черновик',
  ON_MODERATION: 'На модерации',
  APPROVED: 'Одобрена',
  REJECTED: 'Отклонена',
};

export const USER_STATUS = {
  ACTIVE: 'Активен',
  BLOCKED: 'Заблокирован',
};

export const ROLE_LABEL = {
  STUDENT: 'Ученик',
  TUTOR: 'Преподаватель',
  ADMIN: 'Администратор',
  OWNER: 'Владелец',
};

export const FORMAT_LABEL = {
  online: 'Онлайн',
  at_tutor: 'У преподавателя',
  at_student: 'У ученика',
  offline: 'Очно',
  both: 'Любой формат',
};

export const SORT_LABEL = {
  rating_desc: 'По рейтингу',
  price_asc: 'Сначала ниже ориентир цены',
  price_desc: 'Сначала выше ориентир цены',
  experience_desc: 'По стажу',
};

export const DOC_STATUS = {
  PENDING_VERIFICATION: 'Ожидает проверки',
  VERIFIED: 'Проверен',
  REJECTED: 'Отклонён',
};

export const SLOT_STATUS = {
  free: 'Свободен',
  booked: 'Занят',
  blocked: 'Заблокирован',
};

export const LESSON_FORMATS = ['online', 'at_tutor', 'at_student'];

export function cabinetPath(role) {
  if (role === 'STUDENT') return '/student';
  if (role === 'TUTOR') return '/tutor';
  if (role === 'ADMIN') return '/admin';
  if (role === 'OWNER') return '/owner';
  return '/';
}

export function pathAllowed(role, path) {
  if (path.startsWith('/student')) return role === 'STUDENT';
  if (path.startsWith('/tutor')) return role === 'TUTOR';
  if (path.startsWith('/admin')) return role === 'ADMIN' || role === 'OWNER';
  if (path.startsWith('/owner')) return role === 'OWNER';
  return true;
}
