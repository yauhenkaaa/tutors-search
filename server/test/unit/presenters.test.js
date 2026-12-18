import { describe, expect, it } from 'vitest';
import {
  mapAccount,
  mapAdminReview,
  mapAudit,
  mapBooking,
  mapChat,
  mapDocument,
  mapMessage,
  mapPublicTutor,
  mapReview,
  mapSearchItem,
  mapSlot,
  mapTutorSelf,
  mapUserModeration,
} from '../../src/presenters.js';

const when = new Date('2026-12-01T10:00:00.000Z');

describe('presenters', () => {
  it('maps a catalog card without account fields', () => {
    const item = mapSearchItem({
      id: '5',
      full_name: 'Репетитор Анна',
      photo_url: null,
      price_per_hour: '40.00',
      experience_years: 6,
      rating_avg: null,
      reviews_count: '0',
      city: { id: 1, name: 'Минск' },
      subjects: [{ id: 1, name: 'Математика' }],
      formats: ['online'],
      documents_verified: false,
      role: 'ADMIN',
      status: 'APPROVED',
      email: 'hidden@example.com',
    });
    expect(item.id).toBe(5);
    expect(item.price_per_hour).toBe(40);
    expect(item.rating_avg).toBeNull();
    expect(item).not.toHaveProperty('role');
    expect(item).not.toHaveProperty('status');
    expect(item).not.toHaveProperty('email');
  });

  it('maps a tutor profile, a booking and a review reply', () => {
    const self = mapTutorSelf({
      bio: 'Готовлю к экзамену.',
      price_per_hour: '40',
      experience_years: 6,
      city_id: 1,
      city: '{"id":1,"name":"Минск"}',
      subject_ids: [1],
      subjects: [{ id: 1, name: 'Математика' }],
      formats: ['online'],
      metro_station_ids: [],
      metro_stations: [],
      category_ids: [1],
      categories: [{ id: 1, name: 'Школьная программа' }],
      photo_url: null,
      status: 'ON_MODERATION',
      rejection_reason: null,
      is_active: true,
      documents_verified: false,
      rating_avg: null,
      reviews_count: 0,
      documents: [],
    });
    expect(self.status).toBe('ON_MODERATION');
    expect(self.city).toEqual({ id: 1, name: 'Минск' });
    expect(self).not.toHaveProperty('role');

    const booking = mapBooking({
      id: 10,
      student_id: 2,
      tutor_id: 5,
      student_name: 'Ученик Борис',
      tutor_name: 'Репетитор Анна',
      slot_id: 7,
      subject_id: 1,
      subject_name: 'Математика',
      status: 'PENDING',
      rejection_reason: null,
      reference_price_per_hour: 40,
      cancel_before_hours: 12,
      start_time: when,
      end_time: when,
      chat_id: 4,
      created_at: when,
    });
    expect(booking).toMatchObject({ id: 10, status: 'PENDING', chat_id: 4, cancel_before_hours: 12 });

    const review = mapReview({
      id: 8,
      tutor_id: 5,
      author_id: 2,
      author_name: 'Ученик Борис',
      rating: 5,
      body: 'Полезно',
      created_at: when,
      updated_at: when,
      reply_body: 'Спасибо',
      reply_tutor_id: 5,
      reply_created_at: when,
    });
    expect(review.reply).toMatchObject({ text: 'Спасибо', author_id: 5 });
    expect(mapReview({ ...review, reply_body: null }).reply).toBeNull();
    expect(mapAdminReview({
      id: 8,
      tutor_id: 5,
      author_id: 2,
      author_name: 'Ученик Борис',
      rating: 5,
      body: 'Полезно',
      created_at: when,
      updated_at: when,
      is_deleted: true,
      reply_body: null,
    }).is_deleted).toBe(true);
  });

  it('maps account, chat, slot, document and audit rows', () => {
    const account = mapAccount(
      { id: 2, email: 's@example.com', role: 'STUDENT', status: 'ACTIVE', full_name: 'Ученик Борис', phone: null, created_at: when, password_hash: 'secret' },
      { goals: null, study_level: null },
      null,
    );
    expect(account.role).toBe('STUDENT');
    expect(account).not.toHaveProperty('password_hash');

    expect(mapSlot({ id: 7, tutor_id: 5, start_time: when, end_time: when, status: 'booked' }).status).toBe('booked');
    expect(mapMessage({ id: 1, chat_id: 4, sender_id: 2, body: 'Здравствуйте', created_at: when }).text).toBe('Здравствуйте');
    expect(mapChat({
      id: 4,
      booking_id: 10,
      booking_status: 'PENDING',
      peer_id: 5,
      peer_name: 'Репетитор Анна',
      peer_role: 'TUTOR',
      last_message_text: null,
      last_message_at: null,
    }).peer_role).toBe('TUTOR');
    expect(mapDocument({
      id: 1,
      original_name: 'diploma.pdf',
      mime_type: 'application/pdf',
      size_bytes: 8,
      status: 'PENDING_VERIFICATION',
      rejection_reason: null,
      object_key: 'tutors/5/file',
      created_at: when,
    }).original_filename).toBe('diploma.pdf');
    expect(mapAudit({
      id: 1,
      occurred_at: when,
      actor_id: 2,
      actor_role: 'NOBODY',
      action: 'LOGIN_SUCCESS',
      entity_type: 'user',
      entity_id: '2',
      ip: '127.0.0.1',
      user_agent: 'vitest',
      details: { success: true },
    })).toMatchObject({ actor_role: null, success: true, entity_id: 2 });
    expect(mapUserModeration({
      id: 2,
      email: 's@example.com',
      role: 'STUDENT',
      status: 'BLOCKED',
      full_name: 'Ученик Борис',
    }, null).status).toBe('BLOCKED');
    expect(mapPublicTutor({
      id: 5,
      full_name: 'Репетитор Анна',
      photo_url: null,
      bio: 'Готовлю к экзамену.',
      price_per_hour: 40,
      experience_years: 6,
      city: { id: 1, name: 'Минск' },
      metro_stations: [],
      subjects: [{ id: 1, name: 'Математика' }],
      categories: [],
      formats: ['online'],
      documents_verified: false,
      rating_avg: null,
      reviews_count: 0,
    }, []).reviews).toEqual([]);
  });
});
