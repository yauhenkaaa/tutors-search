import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  withTransaction: vi.fn(async (fn) => fn({ tag: 'tx' })),
  query: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

vi.mock('../../src/audit.js', () => ({ writeAudit: vi.fn() }));

vi.mock('../../src/auth/passwords.js', () => ({
  hashPassword: vi.fn(async () => 'hash'),
  verifyPassword: vi.fn(),
}));

vi.mock('../../src/auth/tokens.js', () => ({
  issueSession: vi.fn(async () => ({ accessToken: 'a', refreshToken: 'r', expiresIn: 900 })),
  isJtiRevoked: vi.fn(),
  revokeJti: vi.fn(),
}));

vi.mock('../../src/repositories/users.js', () => ({
  insertUser: vi.fn(async (row) => ({
    id: 1,
    email: row.email,
    role: row.role,
    status: 'ACTIVE',
    full_name: row.fullName,
    created_at: new Date(),
  })),
  insertStudentProfile: vi.fn(),
  updateUserFields: vi.fn(),
  updateStudentProfile: vi.fn(),
  loadUserCore: vi.fn(),
  loadStudentProfile: vi.fn(),
}));

vi.mock('../../src/repositories/tutors.js', () => ({
  findTutorGraph: vi.fn(),
}));

import * as users from '../../src/repositories/users.js';
import { register, updateStudent } from '../../src/services/authService.js';

const meta = { ip: '127.0.0.1', userAgent: 'vitest' };

describe('mass assignment of role', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(['ADMIN', 'OWNER', 'admin'])('rejects registration as %s', async (role) => {
    await expect(register({
      email: 'person@example.com',
      password: 'correct-horse',
      full_name: 'Иван Петров',
      role,
    }, meta)).rejects.toMatchObject({
      status: 422,
      code: 'DOMAIN_RULE',
    });
    expect(users.insertUser).not.toHaveBeenCalled();
  });

  it('registers a student without taking a status from the body', async () => {
    users.loadUserCore.mockResolvedValue({
      id: 1,
      email: 'person@example.com',
      role: 'STUDENT',
      status: 'ACTIVE',
      full_name: 'Иван Петров',
      phone: null,
      created_at: new Date(),
    });
    users.loadStudentProfile.mockResolvedValue({ goals: null, study_level: null });

    await register({
      email: 'Person@Example.com',
      password: 'correct-horse',
      full_name: 'Иван Петров',
      role: 'STUDENT',
      status: 'BLOCKED',
    }, meta);

    expect(users.insertUser).toHaveBeenCalledWith(expect.objectContaining({
      email: 'person@example.com',
      role: 'STUDENT',
    }), expect.anything());
    expect(users.insertUser.mock.calls[0][0]).not.toHaveProperty('status');
  });

  it('does not pass role through a student profile update', async () => {
    users.loadUserCore.mockResolvedValue({
      id: 4,
      email: 'student@example.com',
      role: 'STUDENT',
      status: 'ACTIVE',
      full_name: 'Мария Иванова',
      phone: null,
      created_at: new Date(),
    });
    users.loadStudentProfile.mockResolvedValue({ goals: 'ЕГЭ', study_level: null });

    await updateStudent(4, { full_name: 'Мария Иванова', role: 'ADMIN', goals: 'ЕГЭ' });

    const fields = users.updateUserFields.mock.calls[0][1];
    expect(fields).toEqual({ fullName: 'Мария Иванова' });
    expect(fields).not.toHaveProperty('role');
    expect(users.updateStudentProfile).toHaveBeenCalledWith(4, { goals: 'ЕГЭ' }, expect.anything());
  });
});
