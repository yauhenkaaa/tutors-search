import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  withTransaction: vi.fn(async (fn) => fn({ tag: 'tx' })),
  query: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

vi.mock('../../src/audit.js', () => ({
  writeAudit: vi.fn(),
}));

vi.mock('../../src/repositories/bookings.js', () => ({
  lockSlot: vi.fn(),
  tutorPrice: vi.fn(),
  userActive: vi.fn(),
  tutorTeaches: vi.fn(),
  insertBooking: vi.fn(),
  insertChat: vi.fn(),
  findBooking: vi.fn(),
  lockBooking: vi.fn(),
  listBookings: vi.fn(),
  updateBookingStatus: vi.fn(),
  slotStarted: vi.fn(),
  cancelTooLate: vi.fn(),
}));

import { writeAudit } from '../../src/audit.js';
import * as bookings from '../../src/repositories/bookings.js';
import { cancel, decide } from '../../src/services/bookingService.js';

const meta = { ip: '127.0.0.1', userAgent: 'vitest' };

function view(status, extra = {}) {
  return {
    id: 10,
    student_id: 2,
    tutor_id: 3,
    student_name: 'Ученик Борис',
    tutor_name: 'Репетитор Анна',
    slot_id: 7,
    subject_id: 1,
    subject_name: 'Математика',
    status,
    rejection_reason: null,
    reference_price_per_hour: 40,
    cancel_before_hours: 12,
    start_time: new Date('2027-03-01T10:00:00Z'),
    end_time: new Date('2027-03-01T11:00:00Z'),
    chat_id: 4,
    created_at: new Date('2026-12-01T10:00:00Z'),
    ...extra,
  };
}

function locked(status) {
  return {
    id: 10,
    status,
    student_id: 2,
    tutor_id: 3,
    slot_id: 7,
    created_at: new Date('2026-12-01T10:00:00Z'),
  };
}

describe('booking status transitions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    bookings.updateBookingStatus.mockResolvedValue(true);
  });

  it.each([
    ['PENDING', { action: 'confirm' }, 'CONFIRMED', null],
    ['PENDING', { action: 'reject', rejection_reason: 'нет времени' }, 'REJECTED', 'нет времени'],
    ['CONFIRMED', { action: 'complete' }, 'COMPLETED', null],
  ])('moves %s via %j to %s', async (from, body, to, reason) => {
    bookings.lockBooking.mockResolvedValue(locked(from));
    bookings.slotStarted.mockResolvedValue(true);
    bookings.findBooking.mockResolvedValue(view(to, { rejection_reason: reason }));

    const result = await decide(3, 10, body, meta);

    expect(result.status).toBe(to);
    expect(bookings.updateBookingStatus).toHaveBeenCalledWith(10, to, reason, expect.anything());
    expect(writeAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'BOOKING_UPDATED',
      details: { from, to },
    }), expect.anything());
  });

  it('refuses to complete a lesson before the slot starts', async () => {
    bookings.lockBooking.mockResolvedValue(locked('CONFIRMED'));
    bookings.slotStarted.mockResolvedValue(false);

    await expect(decide(3, 10, { action: 'complete' }, meta)).rejects.toMatchObject({
      status: 409,
      code: 'INVALID_TRANSITION',
    });
    expect(bookings.updateBookingStatus).not.toHaveBeenCalled();
  });

  it.each([
    ['PENDING', 'complete'],
    ['CONFIRMED', 'confirm'],
    ['REJECTED', 'reject'],
    ['CANCELLED', 'confirm'],
    ['COMPLETED', 'complete'],
  ])('rejects %s -> %s', async (from, action) => {
    bookings.lockBooking.mockResolvedValue(locked(from));
    const body = action === 'reject' ? { action, rejection_reason: 'причина' } : { action };

    await expect(decide(3, 10, body, meta)).rejects.toMatchObject({
      status: 409,
      code: 'INVALID_TRANSITION',
    });
    expect(bookings.updateBookingStatus).not.toHaveBeenCalled();
  });

  it('rejects a tutor deciding someone else\'s booking', async () => {
    bookings.lockBooking.mockResolvedValue(locked('PENDING'));

    await expect(decide(9, 10, { action: 'confirm' }, meta)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
  });

  it('rejects an unknown action', async () => {
    bookings.lockBooking.mockResolvedValue(locked('PENDING'));

    await expect(decide(3, 10, { action: 'archive' }, meta)).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  });
});

describe('cancel window', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    bookings.updateBookingStatus.mockResolvedValue(true);
  });

  it.each(['PENDING', 'CONFIRMED'])('cancels %s inside the window', async (status) => {
    bookings.lockBooking.mockResolvedValue(locked(status));
    bookings.cancelTooLate.mockResolvedValue({ too_late: false, hours: 12 });
    bookings.findBooking.mockResolvedValue(view('CANCELLED'));

    const result = await cancel(2, 10, meta);

    expect(result.status).toBe('CANCELLED');
    expect(bookings.updateBookingStatus).toHaveBeenCalledWith(10, 'CANCELLED', null, expect.anything());
  });

  it('refuses cancellation inside the protected window', async () => {
    bookings.lockBooking.mockResolvedValue(locked('CONFIRMED'));
    bookings.cancelTooLate.mockResolvedValue({ too_late: true, hours: 12 });

    await expect(cancel(2, 10, meta)).rejects.toMatchObject({
      status: 422,
      code: 'CANCEL_WINDOW',
      message: 'Отмена возможна не позднее чем за 12 ч до начала',
    });
    expect(bookings.updateBookingStatus).not.toHaveBeenCalled();
  });

  it.each(['REJECTED', 'CANCELLED', 'COMPLETED'])('refuses to cancel %s', async (status) => {
    bookings.lockBooking.mockResolvedValue(locked(status));

    await expect(cancel(2, 10, meta)).rejects.toMatchObject({
      status: 409,
      code: 'INVALID_TRANSITION',
    });
    expect(bookings.cancelTooLate).not.toHaveBeenCalled();
  });

  it('rejects a student cancelling someone else\'s booking', async () => {
    bookings.lockBooking.mockResolvedValue(locked('PENDING'));

    await expect(cancel(8, 10, meta)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
  });
});
