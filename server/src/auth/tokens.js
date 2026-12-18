import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { ACCESS_TTL_SEC, REFRESH_TTL_SEC } from '../constants.js';
import { HttpError } from '../errors.js';
import { kvDel, kvGet, kvSet, setAdd, setMembers } from '../redis.js';

function sign(payload, secret, ttlSec) {
  return jwt.sign(payload, secret, { expiresIn: ttlSec, algorithm: 'HS256' });
}

function verify(token, secret) {
  try {
    return jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'UNAUTHORIZED', 'Недействительный токен');
  }
}

export async function issueSession(user) {
  const accessJti = randomUUID();
  const refreshJti = randomUUID();
  const accessToken = sign(
    { sub: String(user.id), role: user.role, typ: 'access', jti: accessJti },
    config.jwtAccessSecret,
    ACCESS_TTL_SEC,
  );
  const refreshToken = sign(
    { sub: String(user.id), role: user.role, typ: 'refresh', jti: refreshJti },
    config.jwtRefreshSecret,
    REFRESH_TTL_SEC,
  );
  await setAdd(`user:jtis:${user.id}`, accessJti, REFRESH_TTL_SEC);
  await setAdd(`user:jtis:${user.id}`, refreshJti, REFRESH_TTL_SEC);
  return {
    accessToken,
    refreshToken,
    accessJti,
    refreshJti,
    expiresIn: ACCESS_TTL_SEC,
  };
}

export function readAccessToken(token) {
  const payload = verify(token, config.jwtAccessSecret);
  if (payload.typ !== 'access' || !payload.sub || !payload.jti) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Недействительный токен');
  }
  return payload;
}

export function readRefreshToken(token) {
  const payload = verify(token, config.jwtRefreshSecret);
  if (payload.typ !== 'refresh' || !payload.sub || !payload.jti) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Недействительный токен');
  }
  return payload;
}

export async function revokeJti(jti, ttlSec = REFRESH_TTL_SEC) {
  if (!jti) return;
  await kvSet(`bl:jti:${jti}`, '1', ttlSec);
}

export async function isJtiRevoked(jti) {
  if (!jti) return false;
  const value = await kvGet(`bl:jti:${jti}`);
  return value != null;
}

export async function isUserRevoked(userId) {
  const value = await kvGet(`bl:user:${userId}`);
  return value != null;
}

export async function revokeUser(userId) {
  const members = await setMembers(`user:jtis:${userId}`);
  for (const jti of members) {
    await revokeJti(jti, REFRESH_TTL_SEC);
  }
  await kvSet(`bl:user:${userId}`, '1', REFRESH_TTL_SEC);
}

export async function clearUserRevocation(userId) {
  await kvDel(`bl:user:${userId}`);
}

export function parseBearer(header) {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) throw new HttpError(401, 'UNAUTHORIZED', 'Недействительный токен');
  return match[1];
}
