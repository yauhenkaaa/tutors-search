import { logger } from '../logger.js';
import { normalizeError } from '../errors.js';
import { sendError } from '../http.js';

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    next(err);
    return;
  }
  const normalized = normalizeError(err);
  if (normalized.status >= 500) {
    logger.error({ err: err?.message, errors: err?.errors, path: req.originalUrl }, 'request failed');
  }
  sendError(res, normalized.status, normalized.code, normalized.message, normalized.details ?? []);
}

export function notFound(_req, res) {
  sendError(res, 404, 'NOT_FOUND', 'Ресурс не найден');
}
