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

vi.mock('../../src/auth/passwords.js', () => ({
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
}));

vi.mock('../../src/services/reviewService.js', () => ({
  hideReview: vi.fn(async () => ({ id: 8, is_deleted: true })),
}));

vi.mock('../../src/repositories/users.js', () => ({
  findAuthUser: vi.fn(),
  setUserStatus: vi.fn(),
}));

vi.mock('../../src/repositories/tutors.js', () => ({
  listAdminTutors: vi.fn(),
  findTutorRow: vi.fn(),
  findTutorGraph: vi.fn(),
  moderateTutor: vi.fn(),
  moderateDocument: vi.fn(),
  refreshDocumentsVerified: vi.fn(),
  cityExists: vi.fn(),
  bumpDictionaries: vi.fn(),
}));

vi.mock('../../src/repositories/admin.js', () => ({
  dictionaryKind: vi.fn(),
  insertDictionary: vi.fn(),
  updateDictionary: vi.fn(),
  findDictionary: vi.fn(),
  deleteDictionary: vi.fn(),
  metroInUse: vi.fn(),
}));

import { clearUserRevocation } from '../../src/auth/tokens.js';
import { writeAudit } from '../../src/audit.js';
import * as adminRepo from '../../src/repositories/admin.js';
import * as tutors from '../../src/repositories/tutors.js';
import * as users from '../../src/repositories/users.js';
import { hideReview } from '../../src/services/reviewService.js';
import {
  createDictionary,
  deleteDictionary,
  listTutors,
  moderateDocument,
  moderateTutor,
  removeReview,
  unblockUser,
  updateDictionary,
} from '../../src/services/adminService.js';

const actor = { id: 1, role: 'ADMIN' };
const meta = { ip: '127.0.0.1', userAgent: 'vitest' };
const when = new Date('2026-12-01T10:00:00.000Z');

function graph(id = 5) {
  return {
    id,
    email: 'tutor@example.com',
    phone: null,
    full_name: 'Репетитор Анна',
    status: 'APPROVED',
    rejection_reason: null,
    is_active: true,
    documents_verified: false,
    bio: 'Готовлю к экзамену.',
    price_per_hour: 40,
    experience_years: 6,
    city_id: 1,
    city: { id: 1, name: 'Минск' },
    subject_ids: [1],
    subjects: [{ id: 1, name: 'Математика' }],
    formats: ['online'],
    metro_station_ids: [],
    metro_stations: [],
    category_ids: [1],
    categories: [{ id: 1, name: 'Школа' }],
    photo_url: null,
    rating_avg: null,
    reviews_count: 0,
    documents: [],
    created_at: when,
  };
}

describe('admin moderation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('pages the tutor queue and approves an application', async () => {
    tutors.listAdminTutors.mockResolvedValue([graph(5), graph(6)]);
    const page = await listTutors(actor, { limit: 1, status: 'ON_MODERATION' }, meta);
    expect(page.items).toHaveLength(1);
    expect(page.next_cursor).toEqual(expect.any(String));
    expect(writeAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'PII_READ' }));

    tutors.findTutorRow.mockResolvedValue({ user_id: 5, status: 'ON_MODERATION' });
    tutors.findTutorGraph.mockResolvedValue(graph());
    const approved = await moderateTutor(actor, 5, { status: 'APPROVED' }, meta);
    expect(approved.status).toBe('APPROVED');
    expect(tutors.moderateTutor).toHaveBeenCalledWith(5, {
      status: 'APPROVED',
      rejectionReason: null,
      isActive: undefined,
    }, expect.anything());

    tutors.findTutorRow.mockResolvedValue(null);
    await expect(moderateTutor(actor, 9, { status: 'APPROVED' }, meta)).rejects.toMatchObject({ status: 404 });
  });

  it('moderates a document and removes a review', async () => {
    tutors.moderateDocument.mockResolvedValue({
      id: 3,
      tutor_id: 5,
      original_name: 'diploma.pdf',
      mime_type: 'application/pdf',
      size_bytes: 8,
      status: 'VERIFIED',
      rejection_reason: null,
      object_key: 'tutors/5/file',
      created_at: when,
    });
    const document = await moderateDocument(actor, 3, { status: 'VERIFIED' }, meta);
    expect(document.status).toBe('VERIFIED');
    expect(tutors.refreshDocumentsVerified).toHaveBeenCalledWith(5, expect.anything());

    tutors.moderateDocument.mockResolvedValue(null);
    await expect(moderateDocument(actor, 9, { status: 'VERIFIED' }, meta)).rejects.toMatchObject({ status: 404 });

    await expect(removeReview(actor, 8, meta)).resolves.toMatchObject({ id: 8, is_deleted: true });
    expect(hideReview).toHaveBeenCalledWith(actor, 8, meta);
  });

  it('keeps dictionary writes on the whitelist', async () => {
    adminRepo.dictionaryKind.mockImplementation((kind) => {
      if (kind === 'subjects') return { table: 'subjects', hasCity: false };
      if (kind === 'metro-stations') return { table: 'metro_stations', hasCity: true };
      return null;
    });
    await expect(createDictionary('nope', { name: 'Х' })).rejects.toMatchObject({ status: 404 });
    await expect(createDictionary('metro-stations', { name: 'Тверская' })).rejects.toMatchObject({ status: 422 });
    await expect(createDictionary('subjects', { name: 'Химия', city_id: 1 })).rejects.toMatchObject({ status: 422 });
    tutors.cityExists.mockResolvedValue(false);
    await expect(createDictionary('metro-stations', { name: 'Тверская', city_id: 9 })).rejects.toMatchObject({
      status: 422,
      code: 'UNKNOWN_REFERENCE',
    });

    tutors.cityExists.mockResolvedValue(true);
    adminRepo.insertDictionary.mockResolvedValue({ id: 4, name: 'Химия', city_id: null });
    await expect(createDictionary('subjects', { name: ' Химия ' })).resolves.toEqual({
      id: 4,
      kind: 'subjects',
      name: 'Химия',
      city_id: null,
    });

    adminRepo.findDictionary.mockResolvedValue(null);
    await expect(updateDictionary('subjects', 4, { name: 'Химия' })).rejects.toMatchObject({ status: 404 });
    adminRepo.findDictionary.mockResolvedValue({ id: 4, name: 'Старая', city_id: 1 });
    adminRepo.metroInUse.mockResolvedValue(true);
    await expect(updateDictionary('metro-stations', 4, { name: 'Новая', city_id: 2 })).rejects.toMatchObject({
      status: 409,
      code: 'IN_USE',
    });

    adminRepo.findDictionary.mockResolvedValue({ id: 4, name: 'Химия' });
    adminRepo.deleteDictionary.mockResolvedValue(true);
    await deleteDictionary('subjects', 4);
    expect(tutors.bumpDictionaries).toHaveBeenCalled();

    adminRepo.findDictionary.mockResolvedValue(null);
    await expect(deleteDictionary('subjects', 9)).rejects.toMatchObject({ status: 404 });
  });

  it('unblocks a student and clears the revocation', async () => {
    users.findAuthUser.mockResolvedValue({ id: 4, role: 'STUDENT', status: 'BLOCKED' });
    users.setUserStatus.mockResolvedValue({
      id: 4,
      email: 's@example.com',
      role: 'STUDENT',
      status: 'ACTIVE',
      full_name: 'Ученик Борис',
    });
    const result = await unblockUser(actor, 4, { reason: 'ошибка' }, meta);
    expect(result.status).toBe('ACTIVE');
    expect(clearUserRevocation).toHaveBeenCalledWith(4);
  });
});
