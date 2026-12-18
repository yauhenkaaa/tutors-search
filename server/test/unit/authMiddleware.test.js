import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/auth/tokens.js', () => ({
  parseBearer: vi.fn((header) => header.replace(/^Bearer\s+/i, '')),
  readAccessToken: vi.fn(),
  readRefreshToken: vi.fn(),
  isJtiRevoked: vi.fn(),
  isUserRevoked: vi.fn(),
}));

vi.mock('../../src/repositories/users.js', () => ({
  findAuthUser: vi.fn(),
}));

import { isJtiRevoked, isUserRevoked, readAccessToken, readRefreshToken } from '../../src/auth/tokens.js';
import { findAuthUser } from '../../src/repositories/users.js';
import { authenticate, authorize } from '../../src/middleware/auth.js';

function request(roles, header) {
  return {
    path: '/api/v1/auth/me',
    cookies: {},
    openapi: { schema: { 'x-roles': roles }, openApiRoute: '/auth/me' },
    get(name) {
      return name === 'authorization' ? header : undefined;
    },
    user: undefined,
  };
}

function run(middleware, req) {
  return new Promise((resolve, reject) => {
    Promise.resolve(middleware(req, {}, (err) => (err ? reject(err) : resolve(req)))).catch(reject);
  });
}

describe('authenticate and authorize', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readAccessToken.mockReturnValue({ sub: '4', jti: 'jti-1', typ: 'access', role: 'STUDENT' });
    isJtiRevoked.mockResolvedValue(false);
    isUserRevoked.mockResolvedValue(false);
    findAuthUser.mockResolvedValue({ id: 4, role: 'STUDENT', status: 'ACTIVE' });
  });

  it('rejects a missing access token on a protected route', async () => {
    await expect(run(authenticate, request(['STUDENT'], undefined))).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
  });

  it('rejects a token after the user or the jti is revoked', async () => {
    isUserRevoked.mockResolvedValue(true);
    await expect(run(authenticate, request(['STUDENT'], 'Bearer token'))).rejects.toMatchObject({
      status: 401,
      code: 'TOKEN_REVOKED',
    });
  });

  it('rejects a blocked account', async () => {
    findAuthUser.mockResolvedValue({ id: 4, role: 'STUDENT', status: 'BLOCKED' });
    await expect(run(authenticate, request(['STUDENT'], 'Bearer token'))).rejects.toMatchObject({
      status: 403,
      code: 'USER_BLOCKED',
    });
  });

  it('authenticates a refresh cookie and rejects a missing session', async () => {
    readRefreshToken.mockReturnValue({ sub: '4', jti: 'refresh-jti', typ: 'refresh' });
    const req = {
      path: '/api/v1/auth/refresh',
      cookies: { refresh_token: 'refresh' },
      openapi: { schema: { 'x-roles': ['STUDENT'] }, openApiRoute: '/auth/refresh' },
      get: () => undefined,
    };
    await run(authenticate, req);
    expect(req.user.id).toBe(4);
    expect(req.refreshPayload.jti).toBe('refresh-jti');

    findAuthUser.mockResolvedValueOnce(null);
    await expect(run(authenticate, { ...req, user: undefined })).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
  });

  it('allows a guest route without a token and forbids the wrong role', async () => {
    const guest = request(['GUEST'], undefined);
    await expect(run(authenticate, guest)).resolves.toBe(guest);
    await expect(run(authorize, guest)).resolves.toBe(guest);

    const student = request(['TUTOR'], 'Bearer token');
    await run(authenticate, student);
    await expect(run(authorize, student)).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });
});
