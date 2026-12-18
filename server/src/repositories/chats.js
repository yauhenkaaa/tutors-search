import { query } from '../db.js';

export async function listChats(userId, { cursor, limit }) {
  const params = [userId];
  const where = ['(c.student_id = $1 OR c.tutor_id = $1)'];
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where.push(`(COALESCE(lm.created_at, c.created_at), c.id) < ($${params.length - 1}::timestamptz, $${params.length}::bigint)`);
  }
  params.push(limit + 1);
  const { rows } = await query(
    `SELECT c.id, c.booking_id, b.status AS booking_status,
            CASE WHEN c.student_id = $1 THEN c.tutor_id ELSE c.student_id END AS peer_id,
            peer.full_name AS peer_name,
            CASE WHEN c.student_id = $1 THEN 'TUTOR' ELSE 'STUDENT' END AS peer_role,
            lm.body AS last_message_text,
            lm.created_at AS last_message_at,
            COALESCE(lm.created_at, c.created_at) AS activity_at
       FROM chats c
       JOIN bookings b ON b.id = c.booking_id AND b.created_at = c.booking_created_at
       JOIN users peer ON peer.id = CASE WHEN c.student_id = $1 THEN c.tutor_id ELSE c.student_id END
       LEFT JOIN LATERAL (
         SELECT body, created_at
           FROM chat_messages
          WHERE chat_id = c.id
          ORDER BY created_at DESC, id DESC
          LIMIT 1
       ) lm ON true
      WHERE ${where.join(' AND ')}
      ORDER BY COALESCE(lm.created_at, c.created_at) DESC, c.id DESC
      LIMIT $${params.length}`,
    params,
  );
  return rows;
}

export async function findChat(id, client) {
  const { rows } = await query(
    `SELECT c.id, c.booking_id, c.student_id, c.tutor_id, b.status AS booking_status
       FROM chats c
       JOIN bookings b ON b.id = c.booking_id AND b.created_at = c.booking_created_at
      WHERE c.id = $1`,
    [id],
    client,
  );
  return rows[0] ?? null;
}

export async function listMessages(chatId, { cursor, limit }) {
  const params = [chatId];
  const where = ['chat_id = $1'];
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where.push(`(created_at, id) < ($${params.length - 1}::timestamptz, $${params.length}::bigint)`);
  }
  params.push(limit + 1);
  const { rows } = await query(
    `SELECT id, chat_id, sender_id, body, created_at
       FROM chat_messages
      WHERE ${where.join(' AND ')}
      ORDER BY created_at DESC, id DESC
      LIMIT $${params.length}`,
    params,
  );
  return rows;
}

export async function listAllMessages(chatId) {
  const { rows } = await query(
    `SELECT id, chat_id, sender_id, body, created_at
       FROM chat_messages
      WHERE chat_id = $1
      ORDER BY created_at ASC, id ASC`,
    [chatId],
  );
  return rows;
}

export async function insertMessage(row, client) {
  const { rows } = await query(
    `INSERT INTO chat_messages (chat_id, sender_id, body)
     VALUES ($1, $2, $3)
     RETURNING id, chat_id, sender_id, body, created_at`,
    [row.chatId, row.senderId, row.text],
    client,
  );
  return rows[0];
}

export async function findChatByBooking(bookingId) {
  const { rows } = await query(
    `SELECT id FROM chats WHERE booking_id = $1`,
    [bookingId],
  );
  return rows[0] ?? null;
}
