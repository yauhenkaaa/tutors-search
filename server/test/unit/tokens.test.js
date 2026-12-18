import { beforeEach, describe, expect, it } from 'vitest';
import {
  issueSession,
  isJtiRevoked,
  isUserRevoked,
  parseBearer,
  readAccessToken,
  readRefreshToken,
  revokeUser,
} from '../../src/auth/tokens.js';

describe('access tokens and the blocklist', () => {
  beforeEach(async () => {
    const { kvDel } = await import('../../src/redis.js');
    await kvDel('bl:user:4');
  });

  it('issues an access token and rejects a refresh token used as one', async () => {
    const session = await issueSession({ id: 4, role: 'STUDENT' });
    const payload = readAccessToken(session.accessToken);
    expect(payload).toMatchObject({ sub: '4', role: 'STUDENT', typ: 'access' });
    expect(() => readAccessToken(session.refreshToken)).toThrow(expect.objectContaining({
      status: 401,
      code: 'UNAUTHORIZED',
    }));
    expect(readRefreshToken(session.refreshToken).typ).toBe('refresh');
  });

  it('rejects the same access token after the user is blocked', async () => {
    const session = await issueSession({ id: 4, role: 'STUDENT' });
    const { jti, sub } = readAccessToken(session.accessToken);
    expect(await isJtiRevoked(jti)).toBe(false);
    expect(await isUserRevoked(sub)).toBe(false);

    await revokeUser(4);

    expect(await isJtiRevoked(jti)).toBe(true);
    expect(await isUserRevoked(sub)).toBe(true);
  });

  it('parses a bearer header and rejects other schemes', () => {
    expect(parseBearer('Bearer abc.def')).toBe('abc.def');
    expect(parseBearer(undefined)).toBeNull();
    expect(() => parseBearer('Basic abc')).toThrow(expect.objectContaining({ status: 401 }));
  });
});
