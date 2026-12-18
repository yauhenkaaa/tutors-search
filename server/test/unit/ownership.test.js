import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/repositories/bookings.js', () => ({ findBooking: vi.fn() }));
vi.mock('../../src/repositories/chats.js', () => ({ findChat: vi.fn() }));
vi.mock('../../src/repositories/reviews.js', () => ({ findReview: vi.fn() }));
vi.mock('../../src/repositories/tutors.js', () => ({
  findSlot: vi.fn(),
  findDocument: vi.fn(),
}));

import { findBooking } from '../../src/repositories/bookings.js';
import { findChat } from '../../src/repositories/chats.js';
import { findReview } from '../../src/repositories/reviews.js';
import { findDocument, findSlot } from '../../src/repositories/tutors.js';
import { ownBooking, ownChat, ownDocument, ownSlot, ownStudentReview, ownTutorReview } from '../../src/middleware/ownership.js';

function run(middleware, req) {
  return new Promise((resolve, reject) => {
    middleware(req, {}, (err) => (err ? reject(err) : resolve(req)));
  });
}

describe('ownership', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 when a student opens someone else\'s booking', async () => {
    findBooking.mockResolvedValue({ id: 10, student_id: 2, tutor_id: 3 });
    await expect(run(ownBooking('student'), { params: { id: '10' }, user: { id: 8 } })).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
  });

  it('returns 404 when the booking does not exist', async () => {
    findBooking.mockResolvedValue(null);
    await expect(run(ownBooking('tutor'), { params: { id: '10' }, user: { id: 3 } })).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
  });

  it('returns 403 when a tutor opens someone else\'s chat', async () => {
    findChat.mockResolvedValue({ id: 4, student_id: 2, tutor_id: 3 });
    await expect(run(ownChat, { params: { id: '4' }, user: { id: 9 } })).rejects.toMatchObject({
      status: 403,
      message: 'Чужой чат',
    });
  });

  it('lets a participant through', async () => {
    findChat.mockResolvedValue({ id: 4, student_id: 2, tutor_id: 3 });
    const req = { params: { id: '4' }, user: { id: 2 } };
    await run(ownChat, req);
    expect(req.chat.id).toBe(4);
  });

  it('checks slot, document and review owners', async () => {
    findSlot.mockResolvedValue({ id: 1, tutor_id: 9 });
    await expect(run(ownSlot, { params: { id: '1' }, user: { id: 3 } })).rejects.toMatchObject({ status: 403 });
    findSlot.mockResolvedValue({ id: 1, tutor_id: 3 });
    const slotReq = { params: { id: '1' }, user: { id: 3 } };
    await run(ownSlot, slotReq);
    expect(slotReq.slot.id).toBe(1);

    findDocument.mockResolvedValue(null);
    await expect(run(ownDocument, { params: { id: '2' }, user: { id: 3 } })).rejects.toMatchObject({ status: 404 });

    findReview.mockResolvedValue({ id: 8, author_id: 2, tutor_id: 3, is_deleted: true });
    await expect(run(ownStudentReview, { params: { id: '8' }, user: { id: 2 } })).rejects.toMatchObject({ status: 404 });
    findReview.mockResolvedValue({ id: 8, author_id: 2, tutor_id: 3, is_deleted: false });
    await expect(run(ownTutorReview, { params: { id: '8' }, user: { id: 9 } })).rejects.toMatchObject({ status: 403 });
    const reviewReq = { params: { id: '8' }, user: { id: 3 } };
    await run(ownTutorReview, reviewReq);
    expect(reviewReq.review.tutor_id).toBe(3);
  });
});
