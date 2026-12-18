import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  query: vi.fn(),
  withTransaction: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

import { query } from '../../src/db.js';
import * as adminRepo from '../../src/repositories/admin.js';
import * as bookings from '../../src/repositories/bookings.js';
import * as chats from '../../src/repositories/chats.js';
import * as reviews from '../../src/repositories/reviews.js';
import * as tutors from '../../src/repositories/tutors.js';
import * as users from '../../src/repositories/users.js';

const row = {
  id: 1,
  name: 'Физика',
  city_id: 1,
  status: 'ACTIVE',
  n: 1,
  total: 2,
  student: 1,
  tutor: 1,
  admin: 0,
  owner: 0,
  registrations: 1,
  bookings_total: 1,
  bookings_pending: 1,
  bookings_confirmed: 0,
  bookings_rejected: 0,
  bookings_cancelled: 0,
  bookings_completed: 0,
  searches: 3,
  started: true,
  too_late: false,
  hours: 12,
  cancel_before_hours: 12,
  email: 's@example.com',
  role: 'STUDENT',
  full_name: 'Ученик Борис',
  user_id: 5,
};

describe('repository queries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.mockResolvedValue({ rows: [row], rowCount: 1 });
  });

  it('builds dictionary, audit and analytics queries', async () => {
    expect(adminRepo.dictionaryKind('subjects').table).toBe('subjects');
    expect(adminRepo.dictionaryKind('missing')).toBeNull();
    await adminRepo.listSubjects();
    await adminRepo.listCities();
    await adminRepo.listCategories();
    await adminRepo.listMetro(1);
    await adminRepo.listMetro(null);
    expect(String(query.mock.calls.at(-1)[0])).not.toContain('WHERE city_id');

    await expect(adminRepo.findDictionary('nope', 1)).resolves.toBeNull();
    await expect(adminRepo.insertDictionary('metro-stations', { name: 'Тверская', cityId: 2 })).resolves.toMatchObject({ id: 1 });
    expect(String(query.mock.calls.at(-1)[0])).toContain('metro_stations');
    await adminRepo.insertDictionary('subjects', { name: 'Химия' });
    expect(String(query.mock.calls.at(-1)[0])).toContain('INSERT INTO subjects');
    await adminRepo.updateDictionary('cities', 1, { name: 'Гродно' });
    await adminRepo.findDictionary('subjects', 1);
    await adminRepo.deleteDictionary('subjects', 1);
    await expect(adminRepo.metroInUse(1)).resolves.toBe(true);

    await adminRepo.listAudit({
      actorId: 2,
      action: 'LOGIN_SUCCESS',
      entityType: 'user',
      from: '2026-12-01',
      to: '2026-12-08',
      cursor: { t: '2026-12-07T00:00:00.000Z', id: 4 },
      limit: 20,
    });
    const auditSql = String(query.mock.calls.at(-1)[0]);
    expect(auditSql).toContain('actor_id');
    expect(auditSql).toContain('entity_type');
    expect(auditSql).toContain('occurred_at');

    const analytics = await adminRepo.loadAnalytics('2026-12-01', '2026-12-07');
    expect(analytics.dau).toBe(1);
    expect(analytics.roles.student).toBe(1);

    query.mockRejectedValueOnce(new Error('view missing'));
    query.mockResolvedValue({ rows: [row], rowCount: 1 });
    const live = await adminRepo.loadAnalytics('2026-12-01', '2026-12-07');
    expect(live.counts.searches).toBe(3);
    expect(await adminRepo.findAdmin(1)).toMatchObject({ id: 1 });
    expect(await adminRepo.participant(2)).toMatchObject({ email: 's@example.com' });
    expect(await adminRepo.findContentPage('rules')).toMatchObject({ id: 1 });
  });

  it('builds booking, review and chat queries', async () => {
    expect(await bookings.findBooking(1)).toMatchObject({ id: 1 });
    expect(await bookings.lockBooking(1, {})).toMatchObject({ id: 1 });
    await bookings.listBookings({ studentId: 2, tutorId: 3, status: 'PENDING', cursor: { t: '2026-12-01T00:00:00.000Z', id: 1 }, limit: 20 });
    expect(String(query.mock.calls.at(-1)[0])).toContain('student_id');
    await bookings.insertBooking({ studentId: 2, tutorId: 3, slotId: 7, subjectId: 1, price: 40 }, {});
    expect(String(query.mock.calls.at(-1)[0])).toContain(`'PENDING'`);
    await bookings.insertChat(1, {});
    await expect(bookings.tutorTeaches(3, 1)).resolves.toBe(true);
    await expect(bookings.userActive(2)).resolves.toBe(true);
    query.mockResolvedValueOnce({ rows: [] });
    await expect(bookings.userActive(2)).resolves.toBe(false);
    await bookings.updateBookingStatus(1, 'REJECTED', 'нет времени', {});
    expect(String(query.mock.calls.at(-1)[0])).toContain('rejection_reason');
    query.mockResolvedValueOnce({ rows: [] });
    await expect(bookings.cancelTooLate(7)).resolves.toEqual({ too_late: true, hours: 12 });
    await expect(bookings.slotStarted(7)).resolves.toBe(true);
    await expect(bookings.getSettings()).resolves.toMatchObject({ cancel_before_hours: 12 });
    await bookings.updateSettings(6, {});

    await reviews.listTutorReviews(3, { cursor: { t: '2026-12-01T00:00:00.000Z', id: 1 }, limit: 10 });
    expect(String(query.mock.calls.at(-1)[0])).toContain('is_deleted = false');
    await reviews.listAllPublicReviews(3);
    await reviews.findReview(8);
    await expect(reviews.pairHasReview(2, 3)).resolves.toBe(true);
    await reviews.latestCompletedBooking(2, 3);
    expect(String(query.mock.calls.at(-1)[0])).toContain(`'COMPLETED'`);
    await reviews.insertReview({ bookingId: 1, rating: 5, text: 'Хорошо' }, {});
    await reviews.updateReview(8, { rating: 4, text: 'Правка' }, {});
    await expect(reviews.replyExists(8)).resolves.toBe(true);
    await reviews.insertReply(8, 3, 'Спасибо', {});
    await reviews.softDeleteReview(8);

    await chats.listChats(2, { cursor: { t: '2026-12-01T00:00:00.000Z', id: 1 }, limit: 10 });
    expect(String(query.mock.calls.at(-1)[0])).toContain('student_id');
    await chats.findChat(4);
    await chats.listMessages(4, { limit: 10 });
    await chats.listAllMessages(4);
    await chats.insertMessage({ chatId: 4, senderId: 2, text: 'Здравствуйте' }, {});
    await chats.findChatByBooking(1);
  });

  it('builds user and tutor queries without accepting a role column', async () => {
    await users.findAuthUser(2);
    await users.findByEmail('s@example.com');
    await users.insertUser({ email: 's@example.com', passwordHash: 'h', role: 'STUDENT', fullName: 'Ученик Борис', phone: null }, {});
    expect(String(query.mock.calls.at(-1)[0])).toContain('pgp_sym_encrypt');
    await users.insertStudentProfile(2, {});
    await users.updateStudentProfile(2, { goals: 'ЦТ', studyLevel: '11 класс' }, {});
    expect(String(query.mock.calls.at(-1)[0])).toContain('study_level');
    await users.setUserStatus(2, 'BLOCKED');
    expect(String(query.mock.calls.at(-1)[0])).toContain('status');
    await users.loadUserCore(2);
    expect(String(query.mock.calls.at(-1)[0])).toContain('pgp_sym_decrypt');
    await users.loadStudentProfile(2);
    query.mockResolvedValueOnce({ rows: [] });
    await expect(users.loadStudentProfile(9)).resolves.toEqual({ goals: null, study_level: null });

    await tutors.findTutorGraph(5);
    await tutors.listSubjectPairs(5);
    await tutors.isPublicTutor(5);
    expect(String(query.mock.calls.at(-1)[0])).toContain(`'APPROVED'`);
    await tutors.findPublicTutor(5);
    await tutors.listSlots(5, '2026-12-01', '2026-12-31');
    await tutors.findSlot(1);
    await tutors.lockSlot(1, {});
    await tutors.insertSlot(5, '2026-12-20T10:00:00.000Z', {});
    expect(String(query.mock.calls.at(-1)[0])).toContain(`'free'`);
    await tutors.deleteSlot(1, {});
    await expect(tutors.cityExists(1)).resolves.toBe(true);
    await expect(tutors.metroInCity([1], 1)).resolves.toBe(true);
    await tutors.clearMetro(5, {});
    await tutors.listAdminTutors({ status: 'ON_MODERATION', cursor: { t: '2026-12-01T00:00:00.000Z', id: 5 }, limit: 20 });
    expect(query.mock.calls.at(-1)[1]).toContain('ON_MODERATION');
    await tutors.findDocument(1);
    await tutors.deleteDocument(1);
    await tutors.refreshDocumentsVerified(5, {});
    expect(String(query.mock.calls.at(-1)[0])).toContain('documents_verified');
    await tutors.bumpDictionaries();
  });
});
