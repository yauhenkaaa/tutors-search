import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  query: vi.fn(),
  withTransaction: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

vi.mock('../../src/repositories/reviews.js', () => ({
  listAllPublicReviews: vi.fn(),
  listTutorReviews: vi.fn(),
}));

vi.mock('../../src/repositories/admin.js', () => ({
  listSubjects: vi.fn(async () => [{ id: 1, name: 'Математика' }]),
  listCities: vi.fn(async () => [{ id: 1, name: 'Минск' }]),
  listCategories: vi.fn(async () => [{ id: 1, name: 'Школа' }]),
  listMetro: vi.fn(async () => []),
  findContentPage: vi.fn(),
}));

import * as adminRepo from '../../src/repositories/admin.js';
import * as reviews from '../../src/repositories/reviews.js';
import * as tutors from '../../src/repositories/tutors.js';
import { contentPage, getTutor, listReviews, listSlots, listSubjects, search } from '../../src/services/catalogService.js';

describe('catalog rules', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects an inverted price range and a cursor from another sort', async () => {
    await expect(search({ min_price: 50, max_price: 10 })).rejects.toMatchObject({
      status: 422,
      code: 'DOMAIN_RULE',
    });
    await expect(search({
      sort_by: 'price_asc',
      cursor: Buffer.from(JSON.stringify({ sort: 'rating_desc', v: 1, id: 1 }), 'utf8').toString('base64url'),
    })).rejects.toMatchObject({ status: 400, code: 'INVALID_CURSOR' });
  });

  it('returns a page and a cursor without repeating the last row', async () => {
    vi.spyOn(tutors, 'searchTutors').mockResolvedValue([
      row(1, 30),
      row(2, 40),
    ]);
    vi.spyOn(tutors, 'recordSearch').mockResolvedValue();

    const page = await search({ sort_by: 'price_asc', limit: 1 });

    expect(page.items).toHaveLength(1);
    expect(page.items[0].id).toBe(1);
    expect(page.next_cursor).toEqual(expect.any(String));
    const decoded = JSON.parse(Buffer.from(page.next_cursor, 'base64url').toString('utf8'));
    expect(decoded).toMatchObject({ sort: 'price_asc', id: 1, v: 30 });
  });

  it('hides a tutor who is not publicly approved and returns a public card', async () => {
    vi.spyOn(tutors, 'findPublicTutor').mockResolvedValueOnce(null);
    await expect(getTutor(9)).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });

    vi.spyOn(tutors, 'findPublicTutor').mockResolvedValueOnce(row(5, 40));
    reviews.listAllPublicReviews.mockResolvedValue([]);
    const card = await getTutor(5);
    expect(card.id).toBe(5);
    expect(card.reviews).toEqual([]);
    expect(card).not.toHaveProperty('email');
  });

  it('lists public slots and review pages only for a published tutor', async () => {
    vi.spyOn(tutors, 'isPublicTutor').mockResolvedValueOnce(false);
    await expect(listSlots(5, {})).rejects.toMatchObject({ status: 404 });

    vi.spyOn(tutors, 'isPublicTutor').mockResolvedValue(true);
    vi.spyOn(tutors, 'listSlots').mockResolvedValue([
      { id: 1, tutor_id: 5, start_time: new Date('2026-12-02T10:00:00.000Z'), end_time: new Date('2026-12-02T11:00:00.000Z'), status: 'free' },
    ]);
    await expect(listSlots(5, { from: '2026-12-02T12:00:00.000Z', to: '2026-12-02T10:00:00.000Z' })).rejects.toMatchObject({
      status: 422,
    });
    const slots = await listSlots(5, { from: '2026-12-02T10:00:00.000Z', to: '2026-12-03T10:00:00.000Z' });
    expect(slots.items[0]).toMatchObject({ id: 1, status: 'free' });

    const created = new Date('2026-12-01T10:00:00.000Z');
    reviews.listTutorReviews.mockResolvedValue([
      { id: 2, tutor_id: 5, author_id: 1, author_name: 'Ученик', rating: 5, body: 'Новый', created_at: created, updated_at: created, reply_body: null },
      { id: 1, tutor_id: 5, author_id: 1, author_name: 'Ученик', rating: 4, body: 'Старый', created_at: created, updated_at: created, reply_body: null },
    ]);
    const page = await listReviews(5, { limit: 1 });
    expect(page.items).toHaveLength(1);
    expect(page.next_cursor).toEqual(expect.any(String));
    await expect(listSubjects()).resolves.toEqual([{ id: 1, name: 'Математика' }]);
  });

  it('returns a content page and 404 for an unknown slug', async () => {
    adminRepo.findContentPage.mockResolvedValueOnce({
      slug: 'rules',
      title: 'Правила',
      body: 'Текст',
      updated_at: new Date('2026-12-01T10:00:00.000Z'),
    });
    await expect(contentPage('rules')).resolves.toMatchObject({ slug: 'rules', title: 'Правила' });
    adminRepo.findContentPage.mockResolvedValueOnce(null);
    await expect(contentPage('missing')).rejects.toMatchObject({ status: 404 });
  });
});

function row(id, price) {
  return {
    id,
    full_name: `Репетитор ${id}`,
    photo_url: null,
    price_per_hour: price,
    experience_years: 3,
    rating_avg: null,
    reviews_count: 0,
    city: { id: 1, name: 'Минск' },
    subjects: [{ id: 1, name: 'Математика' }],
    formats: ['online'],
    documents_verified: false,
  };
}
