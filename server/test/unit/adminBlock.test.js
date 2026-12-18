import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  withTransaction: vi.fn(async (fn) => fn({ tag: 'tx' })),
  query: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

vi.mock('../../src/audit.js', () => ({ writeAudit: vi.fn() }));

vi.mock('../../src/auth/tokens.js', () => ({
  revokeUser: vi.fn(),
  clearUserRevocation: vi.fn(),
}));

vi.mock('../../src/repositories/users.js', () => ({
  findAuthUser: vi.fn(),
  setUserStatus: vi.fn(),
}));

import { revokeUser } from '../../src/auth/tokens.js';
import * as users from '../../src/repositories/users.js';
import { blockUser } from '../../src/services/adminService.js';

const meta = { ip: '127.0.0.1', userAgent: 'vitest' };
const admin = { id: 1, role: 'ADMIN' };

describe('blockUser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('forbids blocking yourself, the owner, or another administrator', async () => {
    users.findAuthUser.mockResolvedValueOnce({ id: 1, role: 'ADMIN', status: 'ACTIVE' });
    await expect(blockUser(admin, 1, { reason: 'сам' }, meta)).rejects.toMatchObject({ status: 403 });

    users.findAuthUser.mockResolvedValueOnce({ id: 2, role: 'OWNER', status: 'ACTIVE' });
    await expect(blockUser(admin, 2, { reason: 'владелец' }, meta)).rejects.toMatchObject({ status: 403 });

    users.findAuthUser.mockResolvedValueOnce({ id: 3, role: 'ADMIN', status: 'ACTIVE' });
    await expect(blockUser(admin, 3, { reason: 'коллега' }, meta)).rejects.toMatchObject({ status: 403 });
    expect(revokeUser).not.toHaveBeenCalled();
  });

  it('blocks a student and revokes that user tokens', async () => {
    users.findAuthUser.mockResolvedValue({ id: 4, role: 'STUDENT', status: 'ACTIVE', email: 's@example.com', full_name: 'Ученик Борис' });
    users.setUserStatus.mockResolvedValue({
      id: 4,
      email: 's@example.com',
      role: 'STUDENT',
      status: 'BLOCKED',
      full_name: 'Ученик Борис',
    });

    const result = await blockUser(admin, 4, { reason: 'нарушение' }, meta);

    expect(result.status).toBe('BLOCKED');
    expect(users.setUserStatus).toHaveBeenCalledWith(4, 'BLOCKED');
    expect(revokeUser).toHaveBeenCalledWith(4);
  });
});
