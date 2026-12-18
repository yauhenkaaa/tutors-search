import { query } from '../db.js';

const bookingSelect = `
  SELECT b.id, b.student_id, b.tutor_id,
         su.full_name AS student_name,
         tu.full_name AS tutor_name,
         b.slot_id, b.subject_id, s.name AS subject_name,
         b.status, b.rejection_reason,
         COALESCE(b.reference_price_per_hour, 0) AS reference_price_per_hour,
         ss.cancel_before_hours,
         ts.start_time, ts.end_time,
         c.id AS chat_id,
         b.created_at
    FROM bookings b
    JOIN users su ON su.id = b.student_id
    JOIN users tu ON tu.id = b.tutor_id
    JOIN subjects s ON s.id = b.subject_id
    JOIN time_slots ts ON ts.id = b.slot_id
    JOIN chats c ON c.booking_id = b.id
    JOIN system_settings ss ON ss.id = 1
`;

export async function findBooking(id, client) {
  const { rows } = await query(`${bookingSelect} WHERE b.id = $1`, [id], client);
  return rows[0] ?? null;
}

export async function lockBooking(id, client) {
  const { rows } = await query(
    `SELECT id, status, student_id, tutor_id, slot_id, created_at
       FROM bookings WHERE id = $1 FOR UPDATE`,
    [id],
    client,
  );
  return rows[0] ?? null;
}

export async function listBookings({ studentId, tutorId, status, cursor, limit }) {
  const params = [];
  const where = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };
  if (studentId) where.push(`b.student_id = ${add(studentId)}`);
  if (tutorId) where.push(`b.tutor_id = ${add(tutorId)}`);
  if (status) where.push(`b.status = ${add(status)}`);
  if (cursor) {
    where.push(`(b.created_at, b.id) < (${add(cursor.t)}::timestamptz, ${add(cursor.id)}::bigint)`);
  }
  params.push(limit + 1);
  const { rows } = await query(
    `${bookingSelect}
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY b.created_at DESC, b.id DESC
      LIMIT $${params.length}`,
    params,
  );
  return rows;
}

export async function insertBooking(row, client) {
  const { rows } = await query(
    `INSERT INTO bookings (
       student_id, tutor_id, slot_id, subject_id, status, reference_price_per_hour
     ) VALUES ($1, $2, $3, $4, 'PENDING', $5)
     RETURNING id, created_at`,
    [row.studentId, row.tutorId, row.slotId, row.subjectId, row.price],
    client,
  );
  return rows[0];
}

export async function insertChat(bookingId, client) {
  const { rows } = await query(
    `INSERT INTO chats (booking_id, booking_created_at, student_id, tutor_id)
     SELECT id, created_at, student_id, tutor_id
       FROM bookings
      WHERE id = $1
     RETURNING id`,
    [bookingId],
    client,
  );
  return rows[0];
}

export async function tutorTeaches(tutorId, subjectId, client) {
  const { rows } = await query(
    `SELECT 1 FROM tutor_subjects WHERE tutor_id = $1 AND subject_id = $2 LIMIT 1`,
    [tutorId, subjectId],
    client,
  );
  return Boolean(rows[0]);
}

export async function tutorPrice(tutorId, client) {
  const { rows } = await query(
    `SELECT price_per_hour, status, is_active FROM tutors WHERE user_id = $1`,
    [tutorId],
    client,
  );
  return rows[0] ?? null;
}

export async function userActive(userId, client) {
  const { rows } = await query(`SELECT status FROM users WHERE id = $1`, [userId], client);
  return rows[0]?.status === 'ACTIVE';
}

export async function updateBookingStatus(id, status, rejectionReason, client) {
  const { rowCount } = await query(
    `UPDATE bookings
        SET status = $2,
            rejection_reason = CASE WHEN $2 = 'REJECTED' THEN $3 ELSE rejection_reason END
      WHERE id = $1`,
    [id, status, rejectionReason],
    client,
  );
  return rowCount > 0;
}

export async function cancelTooLate(slotId, client) {
  const { rows } = await query(
    `SELECT now() > ts.start_time - make_interval(hours => ss.cancel_before_hours) AS too_late,
            ss.cancel_before_hours AS hours
       FROM time_slots ts
       CROSS JOIN system_settings ss
      WHERE ts.id = $1 AND ss.id = 1`,
    [slotId],
    client,
  );
  return rows[0] ?? { too_late: true, hours: 12 };
}

export async function slotStarted(slotId, client) {
  const { rows } = await query(
    `SELECT start_time <= now() AS started FROM time_slots WHERE id = $1`,
    [slotId],
    client,
  );
  return Boolean(rows[0]?.started);
}

export async function getSettings(client) {
  const { rows } = await query(
    `SELECT cancel_before_hours FROM system_settings WHERE id = 1`,
    [],
    client,
  );
  return rows[0] ?? { cancel_before_hours: 12 };
}

export async function updateSettings(hours, client) {
  const { rows } = await query(
    `UPDATE system_settings SET cancel_before_hours = $1 WHERE id = 1
     RETURNING cancel_before_hours`,
    [hours],
    client,
  );
  return rows[0];
}
