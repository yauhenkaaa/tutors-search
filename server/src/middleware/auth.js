import { parseBearer, readAccessToken, readRefreshToken, isJtiRevoked, isUserRevoked } from '../auth/tokens.js';
import { HttpError } from '../errors.js';
import { findAuthUser } from '../repositories/users.js';

function sessionRoute(req) {
  const route = `${req.openapi?.openApiRoute || ''} ${req.path || ''}`;
  return route.includes('/auth/refresh') || route.includes('/auth/logout');
}

export async function authenticate(req, res, next) {
  try {
    const schema = req.openapi?.schema;
    if (!schema) {
      next();
      return;
    }
    const roles = schema['x-roles'] || [];
    const header = req.get('authorization');

    if (sessionRoute(req)) {
      if (header) {
        const token = parseBearer(header);
        const payload = readAccessToken(token);
        if (await isJtiRevoked(payload.jti)) {
          throw new HttpError(401, 'TOKEN_REVOKED', 'Токен отозван');
        }
        req.accessJti = payload.jti;
      }
      const refreshPayload = readRefreshToken(req.cookies?.refresh_token);
      const user = await findAuthUser(Number(refreshPayload.sub));
      if (!user) throw new HttpError(401, 'UNAUTHORIZED', 'Сессия недействительна');
      req.user = user;
      req.refreshPayload = refreshPayload;
      next();
      return;
    }

    if (!header) {
      if (roles.includes('GUEST')) {
        next();
        return;
      }
      throw new HttpError(401, 'UNAUTHORIZED', 'Требуется access token');
    }

    const payload = readAccessToken(parseBearer(header));
    if (await isJtiRevoked(payload.jti) || await isUserRevoked(payload.sub)) {
      throw new HttpError(401, 'TOKEN_REVOKED', 'Токен отозван');
    }
    const user = await findAuthUser(Number(payload.sub));
    if (!user) throw new HttpError(401, 'UNAUTHORIZED', 'Недействительный токен');
    if (user.status === 'BLOCKED') {
      throw new HttpError(403, 'USER_BLOCKED', 'Учётная запись заблокирована');
    }
    req.user = user;
    req.accessJti = payload.jti;
    next();
  } catch (err) {
    next(err);
  }
}

export function authorize(req, res, next) {
  const roles = req.openapi?.schema?.['x-roles'];
  if (!roles) {
    next();
    return;
  }
  if (!req.user) {
    if (roles.includes('GUEST')) {
      next();
      return;
    }
    next(new HttpError(401, 'UNAUTHORIZED', 'Требуется access token'));
    return;
  }
  if (!roles.includes(req.user.role)) {
    next(new HttpError(403, 'FORBIDDEN', 'Недостаточно прав'));
    return;
  }
  next();
}
