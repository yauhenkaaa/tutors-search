import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertSchema } from '../contract/shape.js';
import { integrationReady } from '../ready.js';

const schemaPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../db/schema.sql');
const PASSWORD = 'correct-horse';

function hoursFromNow(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

function profileBody(extra = {}) {
  return {
    full_name: 'Репетитор Анна',
    phone: '+375291234567',
    bio: 'Готовлю к экзамену по математике и разбираю типовые варианты.',
    price_per_hour: 40,
    experience_years: 6,
    city_id: 1,
    subject_ids: [1],
    formats: ['online'],
    metro_station_ids: [1],
    category_ids: [1],
    photo_url: null,
    ...extra,
  };
}

describe.skipIf(!integrationReady())('api against postgres', () => {
  let ctx;
  let app;
  let pool;
  let admin;
  let sequence = 0;

  beforeAll(async () => {
    const db = await import('../../src/db.js');
    const passwords = await import('../../src/auth/passwords.js');
    const application = await import('../../src/app.js');
    pool = db.pool;
    ctx = await application.createApp();
    app = ctx.app;
    const hash = await passwords.hashPassword(PASSWORD);
    const email = nextEmail('admin');
    await pool.query(
      `INSERT INTO users (email, password_hash, role, full_name)
       VALUES ($1, $2, 'ADMIN', 'Админ Платформы')`,
      [email, hash],
    );
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
    expect(login.status, JSON.stringify(login.body)).toBe(200);
    admin = { token: login.body.access_token, email };
  }, 120000);

  afterAll(async () => {
    if (ctx) {
      const { shutdown } = await import('../../src/app.js');
      await shutdown(ctx);
    }
  });

  function nextEmail(prefix) {
    sequence += 1;
    return `${prefix}.${Date.now()}.${sequence}@example.com`;
  }

  async function register(role, fullName) {
    const email = nextEmail(role.toLowerCase());
    const res = await request(app).post('/api/v1/auth/register').send({
      email,
      password: PASSWORD,
      full_name: fullName,
      role,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return { token: res.body.access_token, user: res.body.user, email };
  }

  async function saveProfile(token, extra) {
    const res = await request(app)
      .put('/api/v1/tutor/profile')
      .set('Authorization', `Bearer ${token}`)
      .send(profileBody(extra));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body;
  }

  async function approve(userId) {
    const res = await request(app)
      .patch(`/api/v1/admin/tutors/${userId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'APPROVED' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body;
  }

  async function insertCatalogTutor({ price, status, active = true, userStatus = 'ACTIVE', reason = null }) {
    const email = nextEmail('catalog');
    const user = await pool.query(
      `INSERT INTO users (email, password_hash, role, status, full_name)
       VALUES ($1, 'hash', 'TUTOR', $2, $3) RETURNING id`,
      [email, userStatus, `Каталог ${price}`],
    );
    const id = user.rows[0].id;
    await pool.query(
      `INSERT INTO tutors (
         user_id, bio, price_per_hour, experience_years, city_id, status, is_active
       ) VALUES ($1, 'Биография для каталога и карточки.', $2, 4, 1, 'DRAFT', true)`,
      [id, price],
    );
    await pool.query(
      `INSERT INTO tutor_subjects (tutor_id, subject_id, prep_category_id) VALUES ($1, 1, 1)`,
      [id],
    );
    await pool.query(`INSERT INTO tutor_formats (tutor_id, format) VALUES ($1, 'online')`, [id]);
    await pool.query(
      `UPDATE tutors SET status = $2, is_active = $3, rejection_reason = $4 WHERE user_id = $1`,
      [id, status, active, reason],
    );
    return id;
  }

  it('returns only approved active tutors and does not repeat rows across cursors', async () => {
    const visible = [];
    for (const price of [90001, 90002, 90003]) {
      visible.push(await insertCatalogTutor({ price, status: 'APPROVED' }));
    }
    const hidden = [
      await insertCatalogTutor({ price: 90004, status: 'ON_MODERATION' }),
      await insertCatalogTutor({ price: 90005, status: 'APPROVED', active: false }),
      await insertCatalogTutor({ price: 90006, status: 'REJECTED', reason: 'Документы не читаются' }),
      await insertCatalogTutor({ price: 90007, status: 'DRAFT' }),
      await insertCatalogTutor({ price: 90008, status: 'APPROVED', userStatus: 'BLOCKED' }),
    ];

    const query = { sort_by: 'price_asc', limit: 2, min_price: 90001, max_price: 90010 };
    const first = await request(app).get('/api/v1/tutors/search').query(query);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    assertSchema('TutorSearchResponse', first.body);
    for (const item of first.body.items) assertSchema('TutorSearchItem', item);
    expect(first.body.items.map((item) => item.price_per_hour)).toEqual([90001, 90002]);
    expect(first.body.next_cursor).toEqual(expect.any(String));

    const second = await request(app).get('/api/v1/tutors/search').query({
      ...query,
      cursor: first.body.next_cursor,
    });
    expect(second.status, JSON.stringify(second.body)).toBe(200);
    assertSchema('TutorSearchResponse', second.body);
    expect(second.body.items.map((item) => item.price_per_hour)).toEqual([90003]);
    expect(second.body.next_cursor).toBeNull();

    const ids = [...first.body.items, ...second.body.items].map((item) => item.id);
    expect(ids).toHaveLength(new Set(ids).size);
    expect(new Set(ids)).toEqual(new Set(visible));
    for (const id of hidden) expect(ids).not.toContain(id);

    const card = await request(app).get(`/api/v1/tutors/${visible[0]}`);
    expect(card.status, JSON.stringify(card.body)).toBe(200);
    assertSchema('TutorPublic', card.body);
    expect(card.body).not.toHaveProperty('email');
    expect(card.body).not.toHaveProperty('phone');
    expect(card.body).not.toHaveProperty('role');

    const concealed = await request(app).get(`/api/v1/tutors/${hidden[0]}`);
    expect(concealed.status).toBe(404);
    assertSchema('Error', concealed.body);

    const badLimit = await request(app).get('/api/v1/tutors/search').query({ limit: 99 });
    expect(badLimit.status).toBe(400);
    assertSchema('Error', badLimit.body);

    const badPrice = await request(app).get('/api/v1/tutors/search').query({ min_price: 20, max_price: 10 });
    expect(badPrice.status).toBe(422);
    assertSchema('Error', badPrice.body);
  });

  it('rejects an overlapping slot and allows the next hour', async () => {
    const tutor = await register('TUTOR', 'Репетитор Анна');
    await saveProfile(tutor.token);
    const base = Date.now() + 5 * 24 * 60 * 60 * 1000;
    const first = await request(app)
      .post('/api/v1/tutor/slots')
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ start_time: new Date(base).toISOString() });
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    expect(first.body.status).toBe('free');

    const overlap = await request(app)
      .post('/api/v1/tutor/slots')
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ start_time: new Date(base + 30 * 60 * 1000).toISOString() });
    expect(overlap.status, JSON.stringify(overlap.body)).toBe(409);
    expect(overlap.body.code).toBe('SLOT_OVERLAP');
    assertSchema('Error', overlap.body);

    const adjacent = await request(app)
      .post('/api/v1/tutor/slots')
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ start_time: new Date(base + 60 * 60 * 1000).toISOString() });
    expect(adjacent.status, JSON.stringify(adjacent.body)).toBe(201);
  });

  it('books a slot once and rejects the second booking', async () => {
    const tutor = await register('TUTOR', 'Репетитор Анна');
    await saveProfile(tutor.token);
    await approve(tutor.user.id);
    const created = await request(app)
      .post('/api/v1/tutor/slots')
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ start_time: hoursFromNow(96) });
    expect(created.status, JSON.stringify(created.body)).toBe(201);

    const student = await register('STUDENT', 'Ученик Борис');
    const other = await register('STUDENT', 'Ученик Вера');
    const booking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ slot_id: created.body.id, subject_id: 1 });
    expect(booking.status, JSON.stringify(booking.body)).toBe(201);
    expect(booking.body.status).toBe('PENDING');

    const slot = await pool.query('SELECT status FROM time_slots WHERE id = $1', [created.body.id]);
    expect(slot.rows[0].status).toBe('booked');

    const again = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${other.token}`)
      .send({ slot_id: created.body.id, subject_id: 1 });
    expect(again.status, JSON.stringify(again.body)).toBe(409);
    expect(again.body.code).toBe('SLOT_TAKEN');
    const count = await pool.query('SELECT COUNT(*)::int AS n FROM bookings WHERE slot_id = $1', [created.body.id]);
    expect(count.rows[0].n).toBe(1);
  });

  it('hides a booking and chat from other users and shows the case to an admin', async () => {
    const tutor = await register('TUTOR', 'Репетитор Анна');
    const strangerTutor = await register('TUTOR', 'Репетитор Глеб');
    await saveProfile(tutor.token);
    await approve(tutor.user.id);
    const slot = await request(app)
      .post('/api/v1/tutor/slots')
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ start_time: hoursFromNow(120) });
    expect(slot.status, JSON.stringify(slot.body)).toBe(201);
    const student = await register('STUDENT', 'Ученик Борис');
    const stranger = await register('STUDENT', 'Ученик Вера');
    const booking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ slot_id: slot.body.id, subject_id: 1 });
    expect(booking.status, JSON.stringify(booking.body)).toBe(201);

    const message = await request(app)
      .post(`/api/v1/chats/${booking.body.chat_id}/messages`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ text: 'Здравствуйте' });
    expect(message.status, JSON.stringify(message.body)).toBe(201);

    const foreignCancel = await request(app)
      .post(`/api/v1/bookings/${booking.body.id}/cancel`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .send({});
    expect(foreignCancel.status).toBe(403);
    assertSchema('Error', foreignCancel.body);

    const foreignDecision = await request(app)
      .patch(`/api/v1/tutor/bookings/${booking.body.id}`)
      .set('Authorization', `Bearer ${strangerTutor.token}`)
      .send({ action: 'confirm' });
    expect(foreignDecision.status).toBe(403);

    const foreignRead = await request(app)
      .get(`/api/v1/chats/${booking.body.chat_id}/messages`)
      .set('Authorization', `Bearer ${stranger.token}`);
    expect(foreignRead.status).toBe(403);
    const foreignTutorRead = await request(app)
      .get(`/api/v1/chats/${booking.body.chat_id}/messages`)
      .set('Authorization', `Bearer ${strangerTutor.token}`);
    expect(foreignTutorRead.status).toBe(403);

    const adminCase = await request(app)
      .get(`/api/v1/admin/cases/${booking.body.id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminCase.status, JSON.stringify(adminCase.body)).toBe(200);
    expect(adminCase.body.booking.id).toBe(booking.body.id);
    expect(adminCase.body.messages.length).toBeGreaterThan(0);
  });

  it('refuses a review before COMPLETED and a second tutor reply', async () => {
    const tutor = await register('TUTOR', 'Репетитор Анна');
    await saveProfile(tutor.token);
    await approve(tutor.user.id);
    const slot = await request(app)
      .post('/api/v1/tutor/slots')
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ start_time: hoursFromNow(144) });
    expect(slot.status, JSON.stringify(slot.body)).toBe(201);
    const student = await register('STUDENT', 'Ученик Борис');
    const booking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ slot_id: slot.body.id, subject_id: 1 });
    expect(booking.status, JSON.stringify(booking.body)).toBe(201);

    const early = await request(app)
      .post(`/api/v1/tutors/${tutor.user.id}/reviews`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ rating: 5, text: 'Рано оставлять отзыв' });
    expect(early.status, JSON.stringify(early.body)).toBe(403);
    expect(early.body.message).toBe('Оставить отзыв можно только после проведенного занятия');
    expect(early.body.code).toBe('REVIEW_NOT_ALLOWED');
    assertSchema('Error', early.body);

    const confirmed = await request(app)
      .patch(`/api/v1/tutor/bookings/${booking.body.id}`)
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ action: 'confirm' });
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
    expect(confirmed.body.status).toBe('CONFIRMED');

    const tooSoon = await request(app)
      .patch(`/api/v1/tutor/bookings/${booking.body.id}`)
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ action: 'complete' });
    expect(tooSoon.status).toBe(409);

    await pool.query(
      `UPDATE time_slots
          SET start_time = now() - interval '2 hours',
              end_time = now() - interval '1 hour'
        WHERE id = $1`,
      [slot.body.id],
    );
    const completed = await request(app)
      .patch(`/api/v1/tutor/bookings/${booking.body.id}`)
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ action: 'complete' });
    expect(completed.status, JSON.stringify(completed.body)).toBe(200);
    expect(completed.body.status).toBe('COMPLETED');

    const review = await request(app)
      .post(`/api/v1/tutors/${tutor.user.id}/reviews`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ rating: 5, text: 'Занятие прошло полезно' });
    expect(review.status, JSON.stringify(review.body)).toBe(201);

    const reply = await request(app)
      .post(`/api/v1/reviews/${review.body.id}/reply`)
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ text: 'Спасибо за отзыв' });
    expect(reply.status, JSON.stringify(reply.body)).toBe(201);

    const second = await request(app)
      .post(`/api/v1/reviews/${review.body.id}/reply`)
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ text: 'Повтор' });
    expect(second.status, JSON.stringify(second.body)).toBe(409);
    expect(second.body.code).toBe('REPLY_EXISTS');
  });

  it('rejects the same access token after a block', async () => {
    const student = await register('STUDENT', 'Ученик Борис');
    const blocked = await request(app)
      .post(`/api/v1/admin/users/${student.user.id}/block`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Нарушение правил' });
    expect(blocked.status, JSON.stringify(blocked.body)).toBe(200);
    expect(blocked.body.status).toBe('BLOCKED');

    const again = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${student.token}`);
    expect(again.status).toBe(401);
    expect(again.body.code).toBe('TOKEN_REVOKED');
    assertSchema('Error', again.body);
  });

  it('enforces the cancel window and the booking transitions', async () => {
    const tutor = await register('TUTOR', 'Репетитор Анна');
    await saveProfile(tutor.token);
    await approve(tutor.user.id);
    const student = await register('STUDENT', 'Ученик Борис');

    const lateSlot = await request(app)
      .post('/api/v1/tutor/slots')
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ start_time: hoursFromNow(1) });
    expect(lateSlot.status, JSON.stringify(lateSlot.body)).toBe(201);
    const lateBooking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ slot_id: lateSlot.body.id, subject_id: 1 });
    expect(lateBooking.status, JSON.stringify(lateBooking.body)).toBe(201);
    const lateCancel = await request(app)
      .post(`/api/v1/bookings/${lateBooking.body.id}/cancel`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({});
    expect(lateCancel.status, JSON.stringify(lateCancel.body)).toBe(422);
    expect(lateCancel.body.code).toBe('CANCEL_WINDOW');

    const freeSlot = await request(app)
      .post('/api/v1/tutor/slots')
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ start_time: hoursFromNow(72) });
    expect(freeSlot.status, JSON.stringify(freeSlot.body)).toBe(201);
    const freeBooking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ slot_id: freeSlot.body.id, subject_id: 1 });
    expect(freeBooking.status, JSON.stringify(freeBooking.body)).toBe(201);
    const cancelled = await request(app)
      .post(`/api/v1/bookings/${freeBooking.body.id}/cancel`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({});
    expect(cancelled.status, JSON.stringify(cancelled.body)).toBe(200);
    expect(cancelled.body.status).toBe('CANCELLED');
    const freed = await pool.query('SELECT status FROM time_slots WHERE id = $1', [freeSlot.body.id]);
    expect(freed.rows[0].status).toBe('free');

    const rejectSlot = await request(app)
      .post('/api/v1/tutor/slots')
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ start_time: hoursFromNow(80) });
    const rejectBooking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ slot_id: rejectSlot.body.id, subject_id: 1 });
    expect(rejectBooking.status, JSON.stringify(rejectBooking.body)).toBe(201);
    const rejected = await request(app)
      .patch(`/api/v1/tutor/bookings/${rejectBooking.body.id}`)
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ action: 'reject', rejection_reason: 'В это время не смогу' });
    expect(rejected.status, JSON.stringify(rejected.body)).toBe(200);
    expect(rejected.body.status).toBe('REJECTED');
    const rejectAgain = await request(app)
      .patch(`/api/v1/tutor/bookings/${rejectBooking.body.id}`)
      .set('Authorization', `Bearer ${tutor.token}`)
      .send({ action: 'confirm' });
    expect(rejectAgain.status).toBe(409);
  });

  it('sends key profile changes back to moderation and rejects role', async () => {
    const tutor = await register('TUTOR', 'Репетитор Анна');
    const rejected = await request(app)
      .put('/api/v1/tutor/profile')
      .set('Authorization', `Bearer ${tutor.token}`)
      .send(profileBody({ role: 'OWNER', status: 'APPROVED' }));
    expect(rejected.status).toBe(400);
    assertSchema('Error', rejected.body);

    const created = await saveProfile(tutor.token);
    expect(created.tutor_profile.status).toBe('ON_MODERATION');
    await approve(tutor.user.id);

    const priced = await saveProfile(tutor.token, { price_per_hour: 55 });
    expect(priced.tutor_profile.status).toBe('APPROVED');

    const renamed = await saveProfile(tutor.token, { full_name: 'Анна Смирнова', price_per_hour: 55 });
    expect(renamed.tutor_profile.status).toBe('ON_MODERATION');
    const hidden = await request(app).get(`/api/v1/tutors/${tutor.user.id}`);
    expect(hidden.status).toBe(404);

    await approve(tutor.user.id);
    const subjects = await saveProfile(tutor.token, {
      full_name: 'Анна Смирнова',
      price_per_hour: 55,
      subject_ids: [2],
    });
    expect(subjects.tutor_profile.status).toBe('ON_MODERATION');
  });

  it('rejects UPDATE and DELETE on audit_logs for a non-owner role', async () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    expect(schema).toContain('REVOKE UPDATE, DELETE ON TABLE audit_logs FROM PUBLIC');

    const role = 'tutor_audit_tester';
    const existing = await pool.query(`SELECT 1 FROM pg_roles WHERE rolname = $1`, [role]);
    if (existing.rowCount) {
      await pool.query(`DROP OWNED BY ${role}`);
      await pool.query(`DROP ROLE ${role}`);
    }
    try {
      await pool.query(`CREATE ROLE ${role} LOGIN PASSWORD 'audit-test-pass'`);
    } catch (err) {
      const denied = /permission denied|must be superuser/i.test(String(err.message));
      expect(denied, err.message).toBe(true);
      const inserted = await pool.query(
        `INSERT INTO audit_logs (action, details) VALUES ('TEST_APPEND', '{"success":true}'::jsonb) RETURNING id`,
      );
      expect(inserted.rowCount).toBe(1);
      console.log(`audit_logs: CREATE ROLE is not permitted (${err.message}). Asserted REVOKE in schema.sql and INSERT for the app user.`);
      return;
    }

    const port = process.env.TEST_DB_PORT || '5432';
    const limited = new pg.Client({
      connectionString: `postgres://${role}:audit-test-pass@127.0.0.1:${port}/tutors_test`,
    });
    try {
      await pool.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
      await pool.query(`GRANT SELECT, INSERT ON TABLE audit_logs TO ${role}`);
      await pool.query(`GRANT USAGE, SELECT ON SEQUENCE audit_logs_id_seq TO ${role}`);
      await limited.connect();
      await expect(limited.query(`UPDATE audit_logs SET action = 'TAMPER'`)).rejects.toMatchObject({ code: '42501' });
      await expect(limited.query('DELETE FROM audit_logs')).rejects.toMatchObject({ code: '42501' });
      const inserted = await limited.query(
        `INSERT INTO audit_logs (action, details) VALUES ('TEST_APPEND', '{"success":true}'::jsonb) RETURNING id`,
      );
      expect(inserted.rowCount).toBe(1);
      console.log('audit_logs: non-owner role cannot UPDATE or DELETE; INSERT is allowed.');
    } finally {
      await limited.end().catch(() => {});
      await pool.query(`DROP OWNED BY ${role}`);
      await pool.query(`DROP ROLE IF EXISTS ${role}`);
    }
  });
});
