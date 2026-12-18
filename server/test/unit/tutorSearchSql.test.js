import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  query: vi.fn(),
  withTransaction: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

import { query } from '../../src/db.js';
import {
  cachedJson,
  idsExist,
  moderateTutor,
  recordSearch,
  replaceTutorRelations,
  searchTutors,
} from '../../src/repositories/tutors.js';

describe('tutor search SQL', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.mockResolvedValue({ rows: [] });
  });

  it('keeps only approved active tutors and pages by price without overlap', async () => {
    await searchTutors({
      sort: 'price_asc',
      limit: 2,
      cursor: { v: 30, id: 5 },
      subjectId: 1,
      cityId: 1,
      minPrice: 10,
      maxPrice: 50,
      minExperience: 1,
      format: 'offline',
    });
    const sql = String(query.mock.calls[0][0]);
    expect(sql).toContain(`t.status = 'APPROVED'`);
    expect(sql).toContain('t.is_active = true');
    expect(sql).toContain(`u.status = 'ACTIVE'`);
    expect(sql).toContain(`IN ('at_tutor', 'at_student')`);
    expect(sql).toContain('price_per_hour >');
  });

  it('does not add a format predicate for both', async () => {
    await searchTutors({ sort: 'rating_desc', limit: 20, format: 'both' });
    const sql = String(query.mock.calls.at(-1)[0]);
    expect(sql).not.toContain(`IN ('at_tutor', 'at_student')`);
    expect(sql).toContain('rating_avg');
  });

  it('filters an exact lesson format', async () => {
    await searchTutors({ sort: 'experience_desc', limit: 20, format: 'online' });
    expect(String(query.mock.calls.at(-1)[0])).toContain('tf.format =');
  });

  it('counts a search and refuses an unknown dictionary table', async () => {
    await recordSearch();
    expect(String(query.mock.calls.at(-1)[0])).toContain('search_events');
    await expect(idsExist('users', [1])).rejects.toThrow(/unexpected dictionary table/);
    await expect(idsExist('subjects', [])).resolves.toBe(true);
  });

  it('replaces subject links only when the set changed', async () => {
    await replaceTutorRelations(5, {
      pairs: [[1, 1]],
      formats: ['online'],
      metroIds: [],
      subjectsChanged: true,
    }, {});
    const sql = query.mock.calls.map((call) => String(call[0])).join('\n');
    expect(sql).toContain('DELETE FROM tutor_subjects');
    expect(sql).toContain('INSERT INTO tutor_subjects');
  });

  it('updates publication only when is_active is provided', async () => {
    query.mockResolvedValue({ rows: [{ user_id: 5, status: 'APPROVED' }] });
    await moderateTutor(5, { status: 'APPROVED', rejectionReason: null, isActive: false }, {});
    expect(String(query.mock.calls.at(-1)[0])).toContain('is_active');
    await moderateTutor(5, { status: 'APPROVED', rejectionReason: null }, {});
    expect(String(query.mock.calls.at(-1)[0])).not.toContain('is_active');
  });

  it('loads a dictionary through the loader when redis is absent', async () => {
    await expect(cachedJson('subjects', async () => [{ id: 1, name: 'Математика' }])).resolves.toEqual([
      { id: 1, name: 'Математика' },
    ]);
  });
});
