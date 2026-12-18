import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { LOGIN_FAILURE_WINDOW_MS, SEARCH_WINDOW_MS } from '../constants.js';
import { sendError } from '../http.js';
import { getRedis } from '../redis.js';

function redisStore(prefix) {
  const redis = getRedis();
  if (!redis) return undefined;
  return new RedisStore({
    prefix,
    sendCommand: (...args) => redis.call(...args),
  });
}

function onLimit(req, res) {
  const reset = req.rateLimit?.resetTime instanceof Date
    ? req.rateLimit.resetTime.getTime()
    : Date.now() + 1000;
  const retryAfter = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
  res.setHeader('Retry-After', String(retryAfter));
  sendError(res, 429, 'RATE_LIMITED', 'Слишком много запросов');
}

let searchLimiter = (_req, _res, next) => next();
let loginLimiter = (_req, _res, next) => next();

export function initLimiters() {
  searchLimiter = rateLimit({
    windowMs: SEARCH_WINDOW_MS,
    limit: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    passOnStoreError: true,
    store: redisStore('rl:search:'),
    handler: onLimit,
  });
  loginLimiter = rateLimit({
    windowMs: LOGIN_FAILURE_WINDOW_MS,
    limit: 5,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    passOnStoreError: true,
    store: redisStore('rl:login:'),
    handler: onLimit,
  });
}

export function limitSearch(req, res, next) {
  return searchLimiter(req, res, next);
}

export function limitLogin(req, res, next) {
  return loginLimiter(req, res, next);
}
