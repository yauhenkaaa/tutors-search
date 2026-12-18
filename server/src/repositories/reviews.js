import { query } from '../db.js';

const reviewSelect = `
  SELECT r.id, r.tutor_id, r.student_id AS author_id, u.full_name AS author_name,
         r.rating, r.body, r.created_at, r.updated_at, r.is_deleted,
         rr.body AS reply_body, rr.tutor_id AS reply_tutor_id, rr.created_at AS reply_created_at
    FROM reviews r
    JOIN users u ON u.id = r.student_id
    LEFT JOIN review_replies rr ON rr.review_id = r.id
`;

export async function listTutorReviews(tutorId, { cursor, limit, includeDeleted = false }) {
  const params = [tutorId];
  const where = ['r.tutor_id = $1'];
  if (!includeDeleted) where.push('r.is_deleted = false');
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where.push(`(r.created_at, r.id) < ($${params.length - 1}::timestamptz, $${params.length}::bigint)`);
  }
  params.push(limit + 1);
  const { rows } = await query(
    `${reviewSelect}
      WHERE ${where.join(' AND ')}
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT $${params.length}`,
    params,
  );
  return rows;
}

export async function listAllPublicReviews(tutorId) {
  const { rows } = await query(
    `${reviewSelect}
      WHERE r.tutor_id = $1 AND r.is_deleted = false
      ORDER BY r.created_at DESC, r.id DESC`,
    [tutorId],
  );
  return rows;
}

export async function findReview(id, client) {
  const { rows } = await query(`${reviewSelect} WHERE r.id = $1`, [id], client);
  return rows[0] ?? null;
}

export async function pairHasReview(studentId, tutorId, client) {
  const { rows } = await query(
    `SELECT id FROM reviews WHERE student_id = $1 AND tutor_id = $2 LIMIT 1`,
    [studentId, tutorId],
    client,
  );
  return Boolean(rows[0]);
}

export async function latestCompletedBooking(studentId, tutorId, client) {
  const { rows } = await query(
    `SELECT b.id, b.created_at
       FROM bookings b
      WHERE b.student_id = $1
        AND b.tutor_id = $2
        AND b.status = 'COMPLETED'
        AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id)
      ORDER BY b.created_at DESC
      LIMIT 1`,
    [studentId, tutorId],
    client,
  );
  return rows[0] ?? null;
}

export async function insertReview(row, client) {
  const { rows } = await query(
    `INSERT INTO reviews (booking_id, booking_created_at, student_id, tutor_id, rating, body)
     SELECT b.id, b.created_at, b.student_id, b.tutor_id, $2, $3
       FROM bookings b
      WHERE b.id = $1
     RETURNING id`,
    [row.bookingId, row.rating, row.text],
    client,
  );
  return rows[0];
}

export async function updateReview(id, fields, client) {
  const sets = [];
  const params = [id];
  if (fields.rating != null) {
    params.push(fields.rating);
    sets.push(`rating = $${params.length}`);
  }
  if (fields.text != null) {
    params.push(fields.text);
    sets.push(`body = $${params.length}`);
  }
  if (sets.length === 0) return false;
  const { rowCount } = await query(
    `UPDATE reviews SET ${sets.join(', ')} WHERE id = $1 AND is_deleted = false`,
    params,
    client,
  );
  return rowCount > 0;
}

export async function replyExists(reviewId, client) {
  const { rows } = await query(
    `SELECT 1 FROM review_replies WHERE review_id = $1`,
    [reviewId],
    client,
  );
  return Boolean(rows[0]);
}

export async function insertReply(reviewId, tutorId, text, client) {
  await query(
    `INSERT INTO review_replies (review_id, tutor_id, body) VALUES ($1, $2, $3)`,
    [reviewId, tutorId, text],
    client,
  );
}

export async function softDeleteReview(id, client) {
  const { rowCount } = await query(
    `UPDATE reviews SET is_deleted = true WHERE id = $1 AND is_deleted = false`,
    [id],
    client,
  );
  return rowCount > 0;
}
