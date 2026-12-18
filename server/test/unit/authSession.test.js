import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  withTransaction: vi.fn(async (fn) => fn({ tag: 'tx' })),
  query: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

vi.mock('../../src/audit.js', () => ({ writeAudit: vi.fn() }));

vi.mock('../../src/auth/passwords.js', () => ({
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
}));

vi.mock('../../src/auth/tokens.js', () => ({
  issueSession: vi.fn(async () => ({ accessToken: 'access', refreshToken: 'refresh', expiresIn: 900 })),
  isJtiRevoked: vi.fn(),
  revokeJti: vi.fn(),
}));

vi.mock('../../src/repositories/users.js', () => ({
  findByEmail: vi.fn(),
  loadUserCore: vi.fn(),
  loadStudentProfile: vi.fn(),
}));

vi.mock('../../src/repositories/tutors.js', () => ({
  findTutorGraph: vi.fn(),
}));

import { writeAudit } from '../../src/audit.js';
import { verifyPassword } from '../../src/auth/passwords.js';
import { isJtiRevoked, revokeJti } from '../../src/auth/tokens.js';
import * as users from '../../src/repositories/users.js';
import { login, logout, refresh } from '../../src/services/authService.js';

const meta = { ip: '127.0.0.1', userAgent: 'vitest' };
const account = {
  id: 2,
  email: 'student@example.com',
  password_hash: 'hash',
  role: 'STUDENT',
  status: 'ACTIVE',
  full_name: 'Ученик Борис',
  phone: null,
  created_at: new Date('2026-12-01T10:00:00.000Z'),
};

describe('login, refresh and logout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    users.loadUserCore.mockResolvedValue(account);
    users.loadStudentProfile.mockResolvedValue({ goals: null, study_level: null });
  });

  it('records a failed login and refuses a blocked account', async () => {
    users.findByEmail.mockResolvedValue(null);
    await expect(login({ email: 'Student@Example.com', password: 'correct-horse' }, meta)).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
    expect(writeAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'LOGIN_FAILURE',
      success: false,
      details: { email: 'student@example.com' },
    }));

    users.findByEmail.mockResolvedValue({ ...account, status: 'BLOCKED' });
    verifyPassword.mockResolvedValue(true);
    await expect(login({ email: 'student@example.com', password: 'correct-horse' }, meta)).rejects.toMatchObject({
      status: 403,
      code: 'USER_BLOCKED',
    });
  });

  it('opens a session for a matching password', async () => {
    users.findByEmail.mockResolvedValue(account);
    verifyPassword.mockResolvedValue(true);
    const result = await login({ email: 'student@example.com', password: 'correct-horse' }, meta);
    expect(result.body.access_token).toBe('access');
    expect(result.body.user.role).toBe('STUDENT');
    expect(result.body.user).not.toHaveProperty('password_hash');
  });

  it('rotates a refresh token and revokes logout tokens', async () => {
    isJtiRevoked.mockResolvedValue(true);
    await expect(refresh(account, { jti: 'old' })).rejects.toMatchObject({ status: 401 });

    isJtiRevoked.mockResolvedValue(false);
    await expect(refresh({ ...account, status: 'BLOCKED' }, { jti: 'old' })).rejects.toMatchObject({
      status: 403,
      code: 'USER_BLOCKED',
    });

    const rotated = await refresh(account, { jti: 'old' });
    expect(revokeJti).toHaveBeenCalledWith('old', expect.any(Number));
    expect(rotated.refreshToken).toBe('refresh');

    await logout(account, { jti: 'refresh-jti' }, 'access-jti');
    expect(revokeJti).toHaveBeenCalledWith('refresh-jti', expect.any(Number));
    expect(revokeJti).toHaveBeenCalledWith('access-jti', expect.any(Number));
  });
});
