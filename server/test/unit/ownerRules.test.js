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
  revokeUser: vi.fn(),
  clearUserRevocation: vi.fn(),
}));

vi.mock('../../src/repositories/users.js', () => ({
  insertUser: vi.fn(),
  updateUserFields: vi.fn(),
  setUserStatus: vi.fn(),
}));

vi.mock('../../src/repositories/admin.js', () => ({
  findAdmin: vi.fn(),
  loadAnalytics: vi.fn(),
  listAudit: vi.fn(),
}));

vi.mock('../../src/repositories/bookings.js', () => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
}));

import * as adminRepo from '../../src/repositories/admin.js';
import * as bookings from '../../src/repositories/bookings.js';
import * as users from '../../src/repositories/users.js';
import { analytics, auditLog, createAdmin, getSettings, revokeAdmin, updateAdmin, updateSettings } from '../../src/services/ownerService.js';

const actor = { id: 1, role: 'OWNER' };
const meta = { ip: '127.0.0.1', userAgent: 'vitest' };
const adminRow = {
  id: 7,
  email: 'admin@example.com',
  status: 'ACTIVE',
  full_name: 'Новый Админ',
  phone: null,
  created_at: new Date('2026-12-01T10:00:00.000Z'),
};

describe('owner rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    users.insertUser.mockResolvedValue({ id: 7, email: 'admin@example.com' });
    adminRepo.findAdmin.mockResolvedValue(adminRow);
  });

  it('creates an administrator and ignores a role in the body', async () => {
    const account = await createAdmin(actor, {
      email: 'Admin@Example.com',
      password: 'correct-horse',
      full_name: 'Новый Админ',
      role: 'OWNER',
    }, meta);

    expect(users.insertUser).toHaveBeenCalledWith(expect.objectContaining({
      email: 'admin@example.com',
      role: 'ADMIN',
    }), expect.anything());
    expect(account.role).toBe('ADMIN');
  });

  it('updates an administrator without accepting a new role', async () => {
    await updateAdmin(actor, 7, { full_name: 'Новый Админ', role: 'OWNER' }, meta);
    expect(users.updateUserFields.mock.calls[0][1]).toEqual({ fullName: 'Новый Админ' });
    expect(users.updateUserFields.mock.calls[0][1]).not.toHaveProperty('role');
  });

  it('returns 404 when the administrator does not exist', async () => {
    adminRepo.findAdmin.mockResolvedValue(null);
    await expect(revokeAdmin(actor, 7, meta)).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('reads and updates the cancel window', async () => {
    bookings.getSettings.mockResolvedValue({ cancel_before_hours: 12 });
    bookings.updateSettings.mockResolvedValue({ cancel_before_hours: 6 });
    await expect(getSettings()).resolves.toEqual({ cancel_before_hours: 12 });
    await expect(updateSettings(actor, 6, meta)).resolves.toEqual({ cancel_before_hours: 6 });
  });

  it('rejects an analytics range that ends before it starts', async () => {
    await expect(analytics({ from: '2026-12-02', to: '2026-12-01' })).rejects.toMatchObject({
      status: 422,
      code: 'DOMAIN_RULE',
    });
  });

  it('computes search-to-booking conversion without money fields', async () => {
    adminRepo.loadAnalytics.mockResolvedValue({
      counts: {
        searches: 4,
        bookings_total: 2,
        registrations: 3,
        bookings_pending: 1,
        bookings_confirmed: 1,
        bookings_rejected: 0,
        bookings_cancelled: 0,
        bookings_completed: 0,
      },
      roles: { total: 5, student: 3, tutor: 1, admin: 1, owner: 0 },
      dau: 2,
      mau: 4,
    });
    const report = await analytics({ from: '2026-12-01', to: '2026-12-07' });
    expect(report.search_to_booking_conversion).toBe(0.5);
    expect(report.users_by_role.STUDENT).toBe(3);
    expect(report).not.toHaveProperty('mrr');
    expect(report).not.toHaveProperty('gmv');
  });

  it('rejects an audit range that ends before it starts', async () => {
    await expect(auditLog({ from: '2026-12-02', to: '2026-12-01' })).rejects.toMatchObject({
      status: 422,
    });
  });
});
