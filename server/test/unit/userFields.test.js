import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  query: vi.fn(),
  withTransaction: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

import { query } from '../../src/db.js';
import { updateUserFields } from '../../src/repositories/users.js';

describe('updateUserFields whitelist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.mockImplementation(async (sql) => {
      if (String(sql).includes('UPDATE')) return { rows: [], rowCount: 1 };
      return { rows: [{ full_name: 'Анна', phone: null }] };
    });
  });

  it('updates name and status and drops role', async () => {
    await updateUserFields(3, { role: 'ADMIN', fullName: 'Анна Смирнова', status: 'BLOCKED' }, {});

    const update = query.mock.calls.find((call) => String(call[0]).includes('UPDATE'));
    expect(update[0]).toContain('full_name');
    expect(update[0]).toContain('status');
    expect(update[0]).not.toMatch(/\brole\b/);
    expect(update[1]).toContain('Анна Смирнова');
    expect(update[1]).toContain('BLOCKED');
    expect(update[1]).not.toContain('ADMIN');
  });

  it('does not write when the only supplied field is role', async () => {
    await updateUserFields(3, { role: 'OWNER' }, {});

    expect(query.mock.calls.some((call) => String(call[0]).includes('UPDATE'))).toBe(false);
  });
});
