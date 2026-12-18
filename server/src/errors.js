export class HttpError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message, details = []) {
  return new HttpError(400, 'VALIDATION_ERROR', message, details);
}

export function mapDetails(errors) {
  if (!Array.isArray(errors)) return [];
  return errors.slice(0, 50).map((item) => {
    const raw = item.path || item.instancePath || '';
    const field = String(raw)
      .replace(/^\//, '')
      .replace(/\//g, '.')
      .replace(/^body\./, '')
      .replace(/^\.body\./, '');
    const detail = {
      message: String(item.message || 'Некорректное значение').slice(0, 500),
    };
    if (field) detail.field = field.slice(0, 200);
    if (item.errorCode) detail.code = String(item.errorCode).replace(/[^A-Za-z0-9_]/g, '_').slice(0, 64);
    return detail;
  });
}

function mapRaise(message) {
  const text = String(message || 'Операция отклонена');
  if (text.includes('Оставить отзыв можно только после проведенного занятия')) {
    return new HttpError(403, 'REVIEW_NOT_ALLOWED', 'Оставить отзыв можно только после проведенного занятия');
  }
  if (text.includes('Слот недоступен') || text.includes('Слот уже занят')) {
    return new HttpError(409, 'SLOT_TAKEN', 'Слот уже занят');
  }
  if (text.includes('не ведёт выбранный предмет') || text.includes('Станция метро') || text.includes('Сначала уберите')) {
    return new HttpError(422, 'DOMAIN_RULE', text);
  }
  if (text.includes('опубликованной анкете')) {
    return new HttpError(404, 'NOT_FOUND', 'Анкета не опубликована');
  }
  if (text.includes('Слот не найден') || text.includes('не найден') || text.includes('Не найден')) {
    return new HttpError(404, 'NOT_FOUND', text);
  }
  if (text.includes('Недопустимый переход') || text.includes('после начала слота') || text.includes('только в статусе PENDING')) {
    return new HttpError(409, 'INVALID_TRANSITION', text);
  }
  if (text.includes('Отмена возможна не позднее')) {
    return new HttpError(422, 'CANCEL_WINDOW', text);
  }
  if (text.includes('После ответа преподавателя') || text.includes('Привязка')) {
    return new HttpError(409, 'CONFLICT', text);
  }
  if (
    text.includes('Ученик не может')
    || text.includes('только преподаватель')
    || text.includes('заблокирован')
    || text.includes('Писать в чат')
  ) {
    return new HttpError(403, 'FORBIDDEN', text);
  }
  if (text.includes('Нельзя ответить на скрытый')) {
    return new HttpError(404, 'NOT_FOUND', 'Отзыв не найден');
  }
  return new HttpError(422, 'DOMAIN_RULE', text);
}

export function translateDbError(err) {
  if (err instanceof HttpError) return err;
  if (!err || typeof err.code !== 'string') return err;
  if (err.code === '23P01' || err.constraint === 'time_slots_no_overlap') {
    return new HttpError(409, 'SLOT_OVERLAP', 'Слот пересекается с другим слотом этого преподавателя');
  }
  if (err.code === '23505') {
    if (err.constraint === 'users_email_key') {
      return new HttpError(409, 'EMAIL_TAKEN', 'Учётная запись с таким email уже есть');
    }
    if (err.constraint === 'booking_slot_lock_pkey' || err.constraint === 'bookings_slot_created_key') {
      return new HttpError(409, 'SLOT_TAKEN', 'Слот уже занят');
    }
    if (err.constraint === 'reviews_booking_id_key') {
      return new HttpError(409, 'REVIEW_EXISTS', 'Отзыв по этой заявке уже существует');
    }
    if (err.constraint === 'review_replies_pkey') {
      return new HttpError(409, 'REPLY_EXISTS', 'Ответ на отзыв уже существует');
    }
    if (String(err.constraint || '').includes('name') || String(err.constraint || '').includes('slug')) {
      return new HttpError(409, 'NAME_TAKEN', 'Такое имя уже занято');
    }
    return new HttpError(409, 'CONFLICT', 'Конфликт уникальности');
  }
  if (err.code === '23503') {
    return new HttpError(409, 'IN_USE', 'Элемент используется и не может быть удалён');
  }
  if (err.code === '23514') {
    return new HttpError(422, 'CHECK_FAILED', 'Нарушено ограничение данных');
  }
  if (err.code === 'P0001') return mapRaise(err.message);
  return err;
}

export function normalizeError(err) {
  if (err instanceof HttpError) return err;
  if (err?.type === 'entity.parse.failed') {
    return new HttpError(400, 'VALIDATION_ERROR', 'Запрос не прошёл проверку', [
      { message: 'Некорректный JSON' },
    ]);
  }
  const rawStatus = Number(err?.status || err?.statusCode || 0);
  if (rawStatus === 413 || /LIMIT_FILE_SIZE|File too large/i.test(err?.message || '')) {
    return new HttpError(422, 'FILE_TOO_LARGE', 'Файл больше 10 МБ');
  }
  if (Array.isArray(err?.errors) && rawStatus >= 400 && rawStatus < 500) {
    const status = rawStatus === 413 ? 422 : rawStatus;
    const code = status === 401
      ? 'UNAUTHORIZED'
      : status === 403
        ? 'FORBIDDEN'
        : status === 404
          ? 'NOT_FOUND'
          : status === 409
            ? 'CONFLICT'
            : status === 422
              ? 'FILE_TOO_LARGE'
              : 'VALIDATION_ERROR';
    const message = code === 'VALIDATION_ERROR' ? 'Запрос не прошёл проверку' : (err.message || 'Ошибка запроса');
    return new HttpError(status, code, message, mapDetails(err.errors));
  }
  if (rawStatus === 404) return new HttpError(404, 'NOT_FOUND', 'Ресурс не найден');
  if (rawStatus === 401) return new HttpError(401, 'UNAUTHORIZED', 'Требуется аутентификация');
  if (rawStatus === 403) return new HttpError(403, 'FORBIDDEN', 'Недостаточно прав');
  if (rawStatus === 405) return new HttpError(405, 'METHOD_NOT_ALLOWED', 'Метод не поддерживается');
  return new HttpError(500, 'INTERNAL_ERROR', 'Внутренняя ошибка');
}
