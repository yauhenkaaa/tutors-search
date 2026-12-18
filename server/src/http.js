import { HttpError } from './errors.js';
import { COOKIE_NAME, COOKIE_PATH, REFRESH_TTL_SEC } from './constants.js';

export function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function iso(value) {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function encodeCursor(payload) {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(value) {
  if (!value) return null;
  try {
    const json = JSON.parse(Buffer.from(String(value), 'base64url').toString('utf8'));
    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      throw new Error('bad cursor');
    }
    return json;
  } catch {
    throw new HttpError(400, 'INVALID_CURSOR', 'Некорректный курсор');
  }
}

export function readTimeCursor(value) {
  const raw = decodeCursor(value);
  if (!raw) return null;
  const time = new Date(raw.t);
  const id = Number(raw.id);
  if (Number.isNaN(time.getTime()) || !Number.isInteger(id) || id < 1) {
    throw new HttpError(400, 'INVALID_CURSOR', 'Некорректный курсор');
  }
  return { t: time.toISOString(), id };
}

export function pageLimit(value) {
  if (value == null || value === '') return 20;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Запрос не прошёл проверку', [
      { field: 'limit', message: 'limit должен быть от 1 до 50' },
    ]);
  }
  return limit;
}

export function requestMeta(req) {
  const agent = req.get('user-agent') || null;
  return {
    ip: req.ip || null,
    userAgent: agent ? agent.slice(0, 512) : null,
    actorId: req.user?.id ?? null,
    actorRole: req.user?.role ?? null,
  };
}

const cookieBase = {
  httpOnly: true,
  sameSite: 'strict',
  path: COOKIE_PATH,
};

export function setRefreshCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    ...cookieBase,
    maxAge: REFRESH_TTL_SEC * 1000,
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieBase);
}

export function sendError(res, status, code, message, details = []) {
  const payload = { code, message, details };
  const validated = new Set([400, 401, 403, 404, 409, 422, 429]);
  if (res.locals.sendingError || !validated.has(status)) {
    res.status(status).type('application/json').send(JSON.stringify(payload));
    return;
  }
  res.locals.sendingError = true;
  res.status(status).json(payload);
}
