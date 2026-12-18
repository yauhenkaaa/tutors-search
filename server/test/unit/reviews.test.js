import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REVIEW_NOT_ALLOWED_MESSAGE } from '../../src/constants.js';

vi.mock('../../src/db.js', () => ({
  withTransaction: vi.fn(async (fn) => fn({ tag: 'tx' })),
  query: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

vi.mock('../../src/audit.js', () => ({
  writeAudit: vi.fn(),
}));

vi.mock('../../src/jobs/rating.js', () => ({
  recalculateTutorRating: vi.fn(),
}));

vi.mock('../../src/repositories/tutors.js', () => ({
  isPublicTutor: vi.fn(),
}));

vi.mock('../../src/repositories/reviews.js', () => ({
  pairHasReview: vi.fn(),
  latestCompletedBooking: vi.fn(),
  insertReview: vi.fn(),
  findReview: vi.fn(),
  updateReview: vi.fn(),
  insertReply: vi.fn(),
  softDeleteReview: vi.fn(),
}));

import * as reviewsRepo from '../../src/repositories/reviews.js';
import * as tutors from '../../src/repositories/tutors.js';
import { createReview, hideReview, reply, updateReview } from '../../src/services/reviewService.js';

const meta = { ip: '127.0.0.1', userAgent: 'vitest' };

function reviewRow(extra = {}) {
  return {
    id: 8,
    tutor_id: 3,
    author_id: 2,
    author_name: 'Ученик Борис',
    rating: 5,
    body: 'Занятие прошло полезно',
    created_at: new Date('2026-12-02T10:00:00Z'),
    updated_at: new Date('2026-12-02T10:00:00Z'),
    is_deleted: false,
    reply_body: null,
    reply_tutor_id: null,
    reply_created_at: null,
    ...extra,
  };
}

describe('reviews', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tutors.isPublicTutor.mockResolvedValue(true);
    reviewsRepo.pairHasReview.mockResolvedValue(false);
  });

  it('refuses a review when the pair has no COMPLETED booking', async () => {
    reviewsRepo.latestCompletedBooking.mockResolvedValue(null);

    await expect(createReview(2, 3, { rating: 5, text: 'Рано' }, meta)).rejects.toMatchObject({
      status: 403,
      code: 'REVIEW_NOT_ALLOWED',
      message: REVIEW_NOT_ALLOWED_MESSAGE,
    });
    expect(reviewsRepo.insertReview).not.toHaveBeenCalled();
  });

  it('creates a review from the latest completed booking', async () => {
    reviewsRepo.latestCompletedBooking.mockResolvedValue({ id: 10, created_at: new Date() });
    reviewsRepo.insertReview.mockResolvedValue({ id: 8 });
    reviewsRepo.findReview.mockResolvedValue(reviewRow());

    const created = await createReview(2, 3, { rating: 5, text: 'Занятие прошло полезно' }, meta);

    expect(created.rating).toBe(5);
    expect(reviewsRepo.insertReview).toHaveBeenCalledWith(
      { bookingId: 10, rating: 5, text: 'Занятие прошло полезно' },
      expect.anything(),
    );
  });

  it('rejects a second tutor reply', async () => {
    await expect(reply(3, reviewRow({ reply_body: 'Спасибо' }), 'Ещё раз')).rejects.toMatchObject({
      status: 409,
      code: 'REPLY_EXISTS',
    });
    expect(reviewsRepo.insertReply).not.toHaveBeenCalled();
  });

  it('stores the first tutor reply', async () => {
    reviewsRepo.findReview.mockResolvedValue(reviewRow({
      reply_body: 'Спасибо за отзыв',
      reply_tutor_id: 3,
      reply_created_at: new Date('2026-12-03T10:00:00Z'),
    }));

    const stored = await reply(3, reviewRow(), 'Спасибо за отзыв');

    expect(reviewsRepo.insertReply).toHaveBeenCalledWith(8, 3, 'Спасибо за отзыв', expect.anything());
    expect(stored.text).toBe('Спасибо за отзыв');
  });

  it('rejects a reply from another tutor', async () => {
    await expect(reply(9, reviewRow(), 'Чужой')).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
  });

  it('rejects a reply to a hidden review and an edit after a reply', async () => {
    await expect(reply(3, reviewRow({ is_deleted: true }), 'Нет')).rejects.toMatchObject({ status: 404 });
    await expect(updateReview(2, reviewRow({ reply_body: 'Спасибо' }), { text: 'Новое' })).rejects.toMatchObject({
      status: 409,
      code: 'REPLY_EXISTS',
    });
    await expect(updateReview(9, reviewRow(), { text: 'Чужое' })).rejects.toMatchObject({ status: 403 });
  });

  it('updates the author review and hides one from moderation', async () => {
    reviewsRepo.findReview.mockResolvedValue(reviewRow({ body: 'Новый текст', rating: 4 }));
    const updated = await updateReview(2, reviewRow(), { rating: 4, text: 'Новый текст' });
    expect(updated.text).toBe('Новый текст');
    expect(reviewsRepo.updateReview).toHaveBeenCalledWith(8, { rating: 4, text: 'Новый текст' }, expect.anything());

    reviewsRepo.findReview
      .mockResolvedValueOnce(reviewRow())
      .mockResolvedValueOnce(reviewRow({ is_deleted: true }));
    const hidden = await hideReview({ id: 1, role: 'ADMIN' }, 8, meta);
    expect(hidden.is_deleted).toBe(true);
    expect(reviewsRepo.softDeleteReview).toHaveBeenCalledWith(8, expect.anything());

    reviewsRepo.findReview.mockResolvedValueOnce(null);
    await expect(hideReview({ id: 1, role: 'ADMIN' }, 8, meta)).rejects.toMatchObject({ status: 404 });
  });
});
