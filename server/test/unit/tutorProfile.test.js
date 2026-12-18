import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  withTransaction: vi.fn(async (fn) => fn({ tag: 'tx' })),
  query: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

vi.mock('../../src/audit.js', () => ({
  writeAudit: vi.fn(),
}));

vi.mock('../../src/services/authService.js', () => ({
  buildMe: vi.fn(async () => ({ id: 5, role: 'TUTOR' })),
}));

vi.mock('../../src/storage/s3.js', () => ({
  putObject: vi.fn(),
  deleteObject: vi.fn(),
  objectUrl: (key) => `http://files/${key}`,
}));

vi.mock('../../src/repositories/users.js', () => ({
  loadUserCore: vi.fn(),
  updateUserFields: vi.fn(),
}));

vi.mock('../../src/repositories/tutors.js', () => ({
  cityExists: vi.fn(async () => true),
  idsExist: vi.fn(async () => true),
  metroInCity: vi.fn(async () => true),
  findTutorRow: vi.fn(),
  listSubjectPairs: vi.fn(),
  clearMetro: vi.fn(),
  updateTutorCore: vi.fn(),
  insertTutor: vi.fn(),
  replaceTutorRelations: vi.fn(),
  insertSlot: vi.fn(),
  deleteSlot: vi.fn(),
  insertDocument: vi.fn(),
}));

import { writeAudit } from '../../src/audit.js';
import { withTransaction } from '../../src/db.js';
import * as tutors from '../../src/repositories/tutors.js';
import * as users from '../../src/repositories/users.js';
import { createSlot, removeSlot, saveProfile, uploadDocument } from '../../src/services/tutorService.js';

const meta = { ip: '127.0.0.1', userAgent: 'vitest' };

function body(extra = {}) {
  return {
    full_name: 'Репетитор Анна',
    phone: '+375291234567',
    bio: 'Готовлю к экзамену по математике.',
    price_per_hour: 40,
    experience_years: 6,
    city_id: 1,
    subject_ids: [1],
    formats: ['online'],
    metro_station_ids: [1],
    category_ids: [1],
    photo_url: null,
    role: 'OWNER',
    status: 'APPROVED',
    rating_avg: 5,
    ...extra,
  };
}

describe('tutor profile moderation and mass assignment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    users.loadUserCore.mockResolvedValue({ full_name: 'Репетитор Анна', role: 'TUTOR' });
    tutors.findTutorRow.mockResolvedValue({ user_id: 5, status: 'APPROVED' });
    tutors.listSubjectPairs.mockResolvedValue([{ subject_id: 1, prep_category_id: 1 }]);
  });

  it('moves an approved profile to ON_MODERATION when the name changes', async () => {
    await saveProfile(5, body({ full_name: 'Анна Смирнова' }), meta);

    expect(users.updateUserFields).toHaveBeenCalledWith(5, {
      fullName: 'Анна Смирнова',
      phone: '+375291234567',
    }, expect.anything());
    expect(users.updateUserFields.mock.calls[0][1]).not.toHaveProperty('role');
    expect(users.updateUserFields.mock.calls[0][1]).not.toHaveProperty('status');
    const core = tutors.updateTutorCore.mock.calls[0][0];
    expect(core).not.toHaveProperty('role');
    expect(core).not.toHaveProperty('status');
    expect(writeAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'TUTOR_STATUS_CHANGED',
      details: expect.objectContaining({ from: 'APPROVED', to: 'ON_MODERATION', name_changed: true }),
    }), expect.anything());
  });

  it('moves an approved profile to ON_MODERATION when subjects change', async () => {
    await saveProfile(5, body({ subject_ids: [2] }), meta);

    expect(tutors.replaceTutorRelations).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ subjectsChanged: true }),
      expect.anything(),
    );
    expect(writeAudit).toHaveBeenCalledWith(expect.objectContaining({
      details: expect.objectContaining({ to: 'ON_MODERATION', subjects_changed: true }),
    }), expect.anything());
  });

  it('keeps an approved profile published when only the price changes', async () => {
    await saveProfile(5, body({ price_per_hour: 55 }), meta);

    expect(writeAudit).not.toHaveBeenCalled();
    expect(tutors.updateTutorCore).toHaveBeenCalledWith(
      expect.objectContaining({ price: 55 }),
      expect.anything(),
    );
  });

  it('queues a new profile for moderation and ignores a supplied role', async () => {
    tutors.findTutorRow.mockResolvedValue(null);

    await saveProfile(5, body({ role: 'ADMIN' }), meta);

    expect(tutors.insertTutor).toHaveBeenCalled();
    expect(tutors.insertTutor.mock.calls[0][0]).not.toHaveProperty('role');
    expect(writeAudit).toHaveBeenCalledWith(expect.objectContaining({
      details: expect.objectContaining({ to: 'ON_MODERATION' }),
    }), expect.anything());
  });
});

describe('tutor slots', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects a slot that starts in the past', async () => {
    const start = new Date(Date.now() - 60 * 1000).toISOString();

    await expect(createSlot(5, start, meta)).rejects.toMatchObject({ status: 422, code: 'DOMAIN_RULE' });
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('refuses to delete a slot that is not free', async () => {
    await expect(removeSlot(5, { id: 1, status: 'booked' }, meta)).rejects.toMatchObject({
      status: 409,
      code: 'SLOT_NOT_FREE',
    });
  });

  it('requires a saved profile before a slot can be created', async () => {
    tutors.findTutorRow.mockResolvedValue(null);
    await expect(createSlot(5, new Date(Date.now() + 86400000).toISOString(), meta)).rejects.toMatchObject({
      status: 409,
      code: 'PROFILE_REQUIRED',
    });
  });

  it('maps an overlapping slot to 409', async () => {
    tutors.findTutorRow.mockResolvedValue({ user_id: 5, status: 'APPROVED' });
    const overlap = Object.assign(new Error('overlap'), {
      code: '23P01',
      constraint: 'time_slots_no_overlap',
    });
    withTransaction.mockRejectedValueOnce(overlap);

    await expect(createSlot(5, new Date(Date.now() + 86400000).toISOString(), meta)).rejects.toMatchObject({
      status: 409,
      code: 'SLOT_OVERLAP',
    });
  });
});

describe('tutor documents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tutors.findTutorRow.mockResolvedValue({ user_id: 5 });
    tutors.insertDocument.mockResolvedValue({
      id: 1,
      original_name: 'diploma.pdf',
      mime_type: 'application/pdf',
      size_bytes: 8,
      status: 'PENDING_VERIFICATION',
      rejection_reason: null,
      object_key: 'tutors/5/file',
      created_at: new Date(),
    });
  });

  it('rejects a file whose bytes do not match the declared type', async () => {
    await expect(uploadDocument(5, {
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
      mimetype: 'application/pdf',
      size: 4,
      originalname: 'fake.pdf',
    }, meta)).rejects.toMatchObject({ status: 422, code: 'UNSUPPORTED_FILE' });
  });

  it('rejects a missing file and a file over 10 MB', async () => {
    await expect(uploadDocument(5, null, meta)).rejects.toMatchObject({ status: 422, code: 'UNSUPPORTED_FILE' });
    await expect(uploadDocument(5, {
      buffer: Buffer.from([0xff, 0xd8, 0xff]),
      mimetype: 'image/jpeg',
      size: 10 * 1024 * 1024 + 1,
      originalname: 'big.jpg',
    }, meta)).rejects.toMatchObject({ status: 422, code: 'FILE_TOO_LARGE' });
  });

  it('accepts a PDF whose header matches', async () => {
    const saved = await uploadDocument(5, {
      buffer: Buffer.from('%PDF-1.4'),
      mimetype: 'application/pdf',
      size: 8,
      originalname: 'diploma.pdf',
    }, meta);

    expect(saved.mime_type).toBe('application/pdf');
    expect(tutors.insertDocument).toHaveBeenCalled();
  });
});
