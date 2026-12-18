import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  query: vi.fn(),
  withTransaction: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

import { query } from '../../src/db.js';
import { writeAudit } from '../../src/audit.js';
import { recalculateTutorRating } from '../../src/jobs/rating.js';

describe('audit and rating', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.mockResolvedValue({ rows: [] });
  });

  it('drops secrets from the audit payload and records success', async () => {
    await writeAudit({
      actorId: 2,
      actorRole: 'STUDENT',
      action: 'LOGIN_SUCCESS',
      entityType: 'user',
      entityId: 2,
      success: true,
      ip: '127.0.0.1',
      userAgent: 'vitest',
      details: { email: 's@example.com', password: 'secret', nested: { token: 'abc' } },
    });
    const details = JSON.parse(query.mock.calls[0][1][7]);
    expect(details.email).toBe('s@example.com');
    expect(details.success).toBe(true);
    expect(details).not.toHaveProperty('password');
    expect(details.nested).not.toHaveProperty('token');
    expect(query.mock.calls[0][0]).toContain('INSERT INTO audit_logs');
  });

  it('recalculates rating_avg from reviews that are still visible', async () => {
    await recalculateTutorRating(9, { tag: 'tx' });
    const sql = String(query.mock.calls[0][0]);
    expect(sql).toContain('rating_avg');
    expect(sql).toContain('is_deleted = false');
    expect(query.mock.calls[0][1]).toEqual([9]);
    expect(query.mock.calls[0][2]).toEqual({ tag: 'tx' });
  });
});
