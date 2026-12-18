import { config } from '../config.js';
import { query } from '../db.js';

const phoneSql = `CASE WHEN phone_encrypted IS NULL THEN NULL ELSE pgp_sym_decrypt(phone_encrypted, $2) END`;

export async function findAuthUser(id) {
  const { rows } = await query(
    `SELECT id, email, role, status, full_name FROM users WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function findByEmail(email) {
  const { rows } = await query(
    `SELECT id, email, password_hash, role, status, full_name FROM users WHERE email = $1`,
    [email],
  );
  return rows[0] ?? null;
}

export async function insertUser({ email, passwordHash, role, fullName, phone }, client) {
  const { rows } = await query(
    `INSERT INTO users (email, password_hash, role, full_name, phone_encrypted)
     VALUES (
       $1, $2, $3, $4,
       CASE WHEN $5::text IS NULL THEN NULL ELSE pgp_sym_encrypt($5, $6) END
     )
     RETURNING id, email, role, status, full_name, created_at`,
    [email, passwordHash, role, fullName, phone ?? null, config.pgcryptoKey],
    client,
  );
  return rows[0];
}

export async function insertStudentProfile(userId, client) {
  await query(`INSERT INTO student_profiles (user_id) VALUES ($1)`, [userId], client);
}

export async function updateUserFields(userId, fields, client) {
  const current = await query(
    `SELECT full_name, ${phoneSql.replaceAll('$2', '$2')} AS phone FROM users WHERE id = $1`,
    [userId, config.pgcryptoKey],
    client,
  );
  const row = current.rows[0];
  if (!row) return null;
  const sets = [];
  const params = [userId];
  if (fields.fullName != null && fields.fullName !== row.full_name) {
    params.push(fields.fullName);
    sets.push(`full_name = $${params.length}`);
  }
  if (fields.phone !== undefined && fields.phone !== row.phone) {
    params.push(fields.phone);
    params.push(config.pgcryptoKey);
    sets.push(`phone_encrypted = CASE WHEN $${params.length - 1}::text IS NULL THEN NULL ELSE pgp_sym_encrypt($${params.length - 1}, $${params.length}) END`);
  }
  if (fields.passwordHash) {
    params.push(fields.passwordHash);
    sets.push(`password_hash = $${params.length}`);
  }
  if (fields.status) {
    params.push(fields.status);
    sets.push(`status = $${params.length}`);
  }
  if (sets.length === 0) return row;
  await query(`UPDATE users SET ${sets.join(', ')} WHERE id = $1`, params, client);
  return row;
}

export async function updateStudentProfile(userId, fields, client) {
  const sets = [];
  const params = [userId];
  if (fields.goals !== undefined) {
    params.push(fields.goals);
    sets.push(`goals = $${params.length}`);
  }
  if (fields.studyLevel !== undefined) {
    params.push(fields.studyLevel);
    sets.push(`study_level = $${params.length}`);
  }
  if (sets.length === 0) return;
  await query(`UPDATE student_profiles SET ${sets.join(', ')} WHERE user_id = $1`, params, client);
}

export async function removeAccount(userId, client) {
  await query(`UPDATE audit_logs SET actor_id = NULL WHERE actor_id = $1`, [userId], client);
  await query(`DELETE FROM bookings WHERE student_id = $1 OR tutor_id = $1`, [userId], client);
  await query(`DELETE FROM chat_messages WHERE sender_id = $1`, [userId], client);
  await query(`DELETE FROM review_replies WHERE tutor_id = $1`, [userId], client);
  await query(`DELETE FROM reviews WHERE student_id = $1 OR tutor_id = $1`, [userId], client);
  await query(`DELETE FROM chats WHERE student_id = $1 OR tutor_id = $1`, [userId], client);
  const { rows } = await query(
    `DELETE FROM users WHERE id = $1 RETURNING avatar_url`,
    [userId],
    client,
  );
  return rows[0]?.avatar_url ?? null;
}

export async function setAvatarUrl(userId, avatarUrl, client) {
  await query(
    `UPDATE users SET avatar_url = $2 WHERE id = $1`,
    [userId, avatarUrl],
    client,
  );
}

export async function setUserStatus(userId, status, client) {
  const { rows } = await query(
    `UPDATE users SET status = $2 WHERE id = $1
     RETURNING id, email, role, status, full_name`,
    [userId, status],
    client,
  );
  return rows[0] ?? null;
}

export async function loadUserCore(userId, client) {
  const { rows } = await query(
    `SELECT id, email, role, status, full_name, avatar_url, created_at,
            CASE WHEN phone_encrypted IS NULL THEN NULL
                 ELSE pgp_sym_decrypt(phone_encrypted, $2)
            END AS phone
       FROM users WHERE id = $1`,
    [userId, config.pgcryptoKey],
    client,
  );
  return rows[0] ?? null;
}

export async function loadStudentProfile(userId, client) {
  const { rows } = await query(
    `SELECT goals, study_level FROM student_profiles WHERE user_id = $1`,
    [userId],
    client,
  );
  if (!rows[0]) return { goals: null, study_level: null };
  return { goals: rows[0].goals, study_level: rows[0].study_level };
}
