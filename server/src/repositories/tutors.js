import { config } from '../config.js';
import { query } from '../db.js';
import { logger } from '../logger.js';
import { getRedis } from '../redis.js';

const graphSelect = `
  t.user_id AS id,
  u.email,
  u.full_name,
  t.created_at,
  CASE WHEN u.phone_encrypted IS NULL THEN NULL
       ELSE pgp_sym_decrypt(u.phone_encrypted, $1)
  END AS phone,
  t.bio,
  t.price_per_hour,
  t.experience_years,
  t.city_id,
  json_build_object('id', c.id, 'name', c.name) AS city,
  t.photo_url,
  t.status,
  t.rejection_reason,
  t.is_active,
  t.documents_verified,
  t.rating_avg,
  (SELECT COUNT(*)::int FROM reviews r WHERE r.tutor_id = t.user_id AND r.is_deleted = false) AS reviews_count,
  COALESCE((
    SELECT json_agg(s.subject_id ORDER BY s.subject_id)
    FROM (SELECT DISTINCT subject_id FROM tutor_subjects WHERE tutor_id = t.user_id) s
  ), '[]'::json) AS subject_ids,
  COALESCE((
    SELECT json_agg(json_build_object('id', s.id, 'name', s.name) ORDER BY s.name)
    FROM (
      SELECT DISTINCT sub.id, sub.name
      FROM tutor_subjects ts
      JOIN subjects sub ON sub.id = ts.subject_id
      WHERE ts.tutor_id = t.user_id
    ) s
  ), '[]'::json) AS subjects,
  COALESCE((
    SELECT json_agg(f.format ORDER BY f.format)
    FROM tutor_formats f WHERE f.tutor_id = t.user_id
  ), '[]'::json) AS formats,
  COALESCE((
    SELECT json_agg(m.metro_station_id ORDER BY m.metro_station_id)
    FROM tutor_metro m WHERE m.tutor_id = t.user_id
  ), '[]'::json) AS metro_station_ids,
  COALESCE((
    SELECT json_agg(json_build_object('id', ms.id, 'name', ms.name, 'city_id', ms.city_id) ORDER BY ms.name)
    FROM tutor_metro tm
    JOIN metro_stations ms ON ms.id = tm.metro_station_id
    WHERE tm.tutor_id = t.user_id
  ), '[]'::json) AS metro_stations,
  COALESCE((
    SELECT json_agg(cat.prep_category_id ORDER BY cat.prep_category_id)
    FROM (SELECT DISTINCT prep_category_id FROM tutor_subjects WHERE tutor_id = t.user_id) cat
  ), '[]'::json) AS category_ids,
  COALESCE((
    SELECT json_agg(json_build_object('id', pc.id, 'name', pc.name) ORDER BY pc.name)
    FROM (
      SELECT DISTINCT pc.id, pc.name
      FROM tutor_subjects ts
      JOIN prep_categories pc ON pc.id = ts.prep_category_id
      WHERE ts.tutor_id = t.user_id
    ) pc
  ), '[]'::json) AS categories,
  COALESCE((
    SELECT json_agg(json_build_object(
      'id', d.id,
      'original_name', d.original_name,
      'mime_type', d.mime_type,
      'size_bytes', d.size_bytes,
      'status', d.status,
      'rejection_reason', d.rejection_reason,
      'object_key', d.object_key,
      'created_at', d.created_at
    ) ORDER BY d.id)
    FROM tutor_documents d WHERE d.tutor_id = t.user_id
  ), '[]'::json) AS documents
`;

export async function findTutorGraph(userId, client) {
  const { rows } = await query(
    `SELECT ${graphSelect}
       FROM tutors t
       JOIN users u ON u.id = t.user_id
       JOIN cities c ON c.id = t.city_id
      WHERE t.user_id = $2`,
    [config.pgcryptoKey, userId],
    client,
  );
  return rows[0] ?? null;
}

export async function findTutorRow(userId, client) {
  const { rows } = await query(
    `SELECT user_id, status, city_id, is_active FROM tutors WHERE user_id = $1`,
    [userId],
    client,
  );
  return rows[0] ?? null;
}

export async function listSubjectPairs(userId, client) {
  const { rows } = await query(
    `SELECT subject_id, prep_category_id FROM tutor_subjects WHERE tutor_id = $1`,
    [userId],
    client,
  );
  return rows;
}

const searchOrder = {
  rating_desc: {
    orderBy: 'COALESCE(t.rating_avg, -1) DESC, t.user_id ASC',
    predicate: (v, id) => `(COALESCE(t.rating_avg, -1) < ${v} OR (COALESCE(t.rating_avg, -1) = ${v} AND t.user_id > ${id}))`,
    value: (row) => (row.rating_avg == null ? -1 : Number(row.rating_avg)),
  },
  price_asc: {
    orderBy: 't.price_per_hour ASC, t.user_id ASC',
    predicate: (v, id) => `(t.price_per_hour > ${v} OR (t.price_per_hour = ${v} AND t.user_id > ${id}))`,
    value: (row) => Number(row.price_per_hour),
  },
  price_desc: {
    orderBy: 't.price_per_hour DESC, t.user_id ASC',
    predicate: (v, id) => `(t.price_per_hour < ${v} OR (t.price_per_hour = ${v} AND t.user_id > ${id}))`,
    value: (row) => Number(row.price_per_hour),
  },
  experience_desc: {
    orderBy: 't.experience_years DESC, t.user_id ASC',
    predicate: (v, id) => `(t.experience_years < ${v} OR (t.experience_years = ${v} AND t.user_id > ${id}))`,
    value: (row) => Number(row.experience_years),
  },
};

export function searchSortValue(sort, row) {
  return searchOrder[sort].value(row);
}

export async function searchTutors(filters) {
  const sort = searchOrder[filters.sort] ? filters.sort : 'rating_desc';
  const params = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };
  const where = [
    `t.status = 'APPROVED'`,
    `t.is_active = true`,
    `u.status = 'ACTIVE'`,
    `EXISTS (SELECT 1 FROM tutor_subjects ts0 WHERE ts0.tutor_id = t.user_id)`,
    `EXISTS (SELECT 1 FROM tutor_formats tf0 WHERE tf0.tutor_id = t.user_id)`,
  ];
  if (filters.subjectId) {
    where.push(`EXISTS (SELECT 1 FROM tutor_subjects ts WHERE ts.tutor_id = t.user_id AND ts.subject_id = ${add(filters.subjectId)})`);
  }
  if (filters.cityId) where.push(`t.city_id = ${add(filters.cityId)}`);
  if (filters.minPrice != null) where.push(`t.price_per_hour >= ${add(filters.minPrice)}`);
  if (filters.maxPrice != null) where.push(`t.price_per_hour <= ${add(filters.maxPrice)}`);
  if (filters.minExperience != null) where.push(`t.experience_years >= ${add(filters.minExperience)}`);
  if (filters.format && filters.format !== 'both') {
    if (filters.format === 'offline') {
      where.push(`EXISTS (SELECT 1 FROM tutor_formats tf WHERE tf.tutor_id = t.user_id AND tf.format IN ('at_tutor', 'at_student'))`);
    } else {
      where.push(`EXISTS (SELECT 1 FROM tutor_formats tf WHERE tf.tutor_id = t.user_id AND tf.format = ${add(filters.format)})`);
    }
  }
  if (filters.cursor) {
    const v = add(filters.cursor.v);
    const id = add(filters.cursor.id);
    where.push(searchOrder[sort].predicate(v, id));
  }
  const limit = add(filters.limit + 1);
  const { rows } = await query(
    `SELECT t.user_id AS id, u.full_name, t.photo_url, t.price_per_hour, t.experience_years,
            t.rating_avg, t.documents_verified,
            json_build_object('id', c.id, 'name', c.name) AS city,
            (SELECT COUNT(*)::int FROM reviews r WHERE r.tutor_id = t.user_id AND r.is_deleted = false) AS reviews_count,
            COALESCE((
              SELECT json_agg(json_build_object('id', s.id, 'name', s.name) ORDER BY s.name)
              FROM (
                SELECT DISTINCT sub.id, sub.name
                FROM tutor_subjects ts
                JOIN subjects sub ON sub.id = ts.subject_id
                WHERE ts.tutor_id = t.user_id
              ) s
            ), '[]'::json) AS subjects,
            COALESCE((
              SELECT json_agg(f.format ORDER BY f.format)
              FROM tutor_formats f WHERE f.tutor_id = t.user_id
            ), '[]'::json) AS formats
       FROM tutors t
       JOIN users u ON u.id = t.user_id
       JOIN cities c ON c.id = t.city_id
      WHERE ${where.join(' AND ')}
      ORDER BY ${searchOrder[sort].orderBy}
      LIMIT ${limit}`,
    params,
  );
  return rows;
}

export async function recordSearch() {
  try {
    await query(
      `INSERT INTO search_events (day, search_count)
       VALUES ((now() AT TIME ZONE 'UTC')::date, 1)
       ON CONFLICT (day) DO UPDATE SET search_count = search_events.search_count + 1`,
    );
  } catch (err) {
    logger.warn({ err: err.message }, 'search counter failed');
  }
}

export async function isPublicTutor(userId) {
  const { rows } = await query(
    `SELECT t.user_id
       FROM tutors t
       JOIN users u ON u.id = t.user_id
      WHERE t.user_id = $1
        AND t.status = 'APPROVED'
        AND t.is_active = true
        AND u.status = 'ACTIVE'`,
    [userId],
  );
  return Boolean(rows[0]);
}

export async function findPublicTutor(userId) {
  const { rows } = await query(
    `SELECT t.user_id AS id, u.full_name, t.photo_url, t.bio, t.price_per_hour, t.experience_years,
            t.documents_verified, t.rating_avg,
            json_build_object('id', c.id, 'name', c.name) AS city,
            (SELECT COUNT(*)::int FROM reviews r WHERE r.tutor_id = t.user_id AND r.is_deleted = false) AS reviews_count,
            COALESCE((
              SELECT json_agg(json_build_object('id', ms.id, 'name', ms.name, 'city_id', ms.city_id) ORDER BY ms.name)
              FROM tutor_metro tm
              JOIN metro_stations ms ON ms.id = tm.metro_station_id
              WHERE tm.tutor_id = t.user_id
            ), '[]'::json) AS metro_stations,
            COALESCE((
              SELECT json_agg(json_build_object('id', s.id, 'name', s.name) ORDER BY s.name)
              FROM (
                SELECT DISTINCT sub.id, sub.name
                FROM tutor_subjects ts
                JOIN subjects sub ON sub.id = ts.subject_id
                WHERE ts.tutor_id = t.user_id
              ) s
            ), '[]'::json) AS subjects,
            COALESCE((
              SELECT json_agg(json_build_object('id', pc.id, 'name', pc.name) ORDER BY pc.name)
              FROM (
                SELECT DISTINCT pc.id, pc.name
                FROM tutor_subjects ts
                JOIN prep_categories pc ON pc.id = ts.prep_category_id
                WHERE ts.tutor_id = t.user_id
              ) pc
            ), '[]'::json) AS categories,
            COALESCE((
              SELECT json_agg(f.format ORDER BY f.format)
              FROM tutor_formats f WHERE f.tutor_id = t.user_id
            ), '[]'::json) AS formats
       FROM tutors t
       JOIN users u ON u.id = t.user_id
       JOIN cities c ON c.id = t.city_id
      WHERE t.user_id = $1
        AND t.status = 'APPROVED'
        AND t.is_active = true
        AND u.status = 'ACTIVE'`,
    [userId],
  );
  return rows[0] ?? null;
}

export async function listSlots(tutorId, from, to) {
  const { rows } = await query(
    `SELECT id, tutor_id, start_time, end_time, status
       FROM time_slots
      WHERE tutor_id = $1
        AND start_time >= $2
        AND start_time < $3
      ORDER BY start_time, id`,
    [tutorId, from, to],
  );
  return rows;
}

export async function findSlot(id, client) {
  const { rows } = await query(
    `SELECT id, tutor_id, start_time, end_time, status FROM time_slots WHERE id = $1`,
    [id],
    client,
  );
  return rows[0] ?? null;
}

export async function lockSlot(id, client) {
  const { rows } = await query(
    `SELECT id, tutor_id, start_time, end_time, status
       FROM time_slots WHERE id = $1 FOR UPDATE`,
    [id],
    client,
  );
  return rows[0] ?? null;
}

export async function insertSlot(tutorId, startTime, client) {
  const { rows } = await query(
    `INSERT INTO time_slots (tutor_id, start_time, end_time, during, status)
     VALUES (
       $1,
       $2::timestamptz,
       $2::timestamptz + interval '60 minutes',
       tstzrange($2::timestamptz, $2::timestamptz + interval '60 minutes', '[)'),
       'free'
     )
     RETURNING id, tutor_id, start_time, end_time, status`,
    [tutorId, startTime],
    client,
  );
  return rows[0];
}

export async function deleteSlot(id, client) {
  await query(`DELETE FROM time_slots WHERE id = $1 AND status = 'free'`, [id], client);
}

const ID_TABLES = new Set(['subjects', 'prep_categories', 'cities', 'metro_stations']);

export async function idsExist(table, ids, client) {
  if (!ID_TABLES.has(table)) throw new Error('unexpected dictionary table');
  if (ids.length === 0) return true;
  const { rows } = await query(
    `SELECT id FROM ${table} WHERE id = ANY($1::int[])`,
    [ids],
    client,
  );
  return rows.length === new Set(ids).size;
}

export async function clearMetro(tutorId, client) {
  await query(`DELETE FROM tutor_metro WHERE tutor_id = $1`, [tutorId], client);
}

export async function metroInCity(ids, cityId, client) {
  if (ids.length === 0) return true;
  const { rows } = await query(
    `SELECT id FROM metro_stations WHERE city_id = $2 AND id = ANY($1::int[])`,
    [ids, cityId],
    client,
  );
  return rows.length === new Set(ids).size;
}

export async function cityExists(id, client) {
  const { rows } = await query(`SELECT id FROM cities WHERE id = $1`, [id], client);
  return Boolean(rows[0]);
}

export async function replaceTutorRelations(tutorId, { pairs, formats, metroIds, subjectsChanged }, client) {
  await query(`DELETE FROM tutor_metro WHERE tutor_id = $1`, [tutorId], client);
  await query(`DELETE FROM tutor_formats WHERE tutor_id = $1`, [tutorId], client);
  if (metroIds.length) {
    await query(
      `INSERT INTO tutor_metro (tutor_id, metro_station_id)
       SELECT $1, x FROM unnest($2::int[]) AS x`,
      [tutorId, metroIds],
      client,
    );
  }
  if (formats.length) {
    await query(
      `INSERT INTO tutor_formats (tutor_id, format)
       SELECT $1, x FROM unnest($2::text[]) AS x`,
      [tutorId, formats],
      client,
    );
  }
  if (subjectsChanged) {
    await query(`DELETE FROM tutor_subjects WHERE tutor_id = $1`, [tutorId], client);
    if (pairs.length) {
      await query(
        `INSERT INTO tutor_subjects (tutor_id, subject_id, prep_category_id)
         SELECT $1, s, c
           FROM unnest($2::int[], $3::int[]) AS pair(s, c)`,
        [tutorId, pairs.map((pair) => pair[0]), pairs.map((pair) => pair[1])],
        client,
      );
    }
  }
}

export async function insertTutor(row, client) {
  await query(
    `INSERT INTO tutors (
       user_id, bio, price_per_hour, experience_years, city_id, photo_url, status
     ) VALUES ($1, $2, $3, $4, $5, $6, 'ON_MODERATION')`,
    [row.userId, row.bio, row.price, row.experienceYears, row.cityId, row.photoUrl],
    client,
  );
}

export async function updateTutorCore(row, client) {
  await query(
    `UPDATE tutors
        SET bio = $2,
            price_per_hour = $3,
            experience_years = $4,
            city_id = $5,
            photo_url = $6,
            status = CASE WHEN status = 'DRAFT' THEN 'ON_MODERATION' ELSE status END,
            rejection_reason = CASE WHEN status = 'DRAFT' THEN NULL ELSE rejection_reason END
      WHERE user_id = $1`,
    [row.userId, row.bio, row.price, row.experienceYears, row.cityId, row.photoUrl],
    client,
  );
}

export async function insertDocument(row, client) {
  const { rows } = await query(
    `INSERT INTO tutor_documents
      (tutor_id, object_key, original_name, mime_type, size_bytes, status)
     VALUES ($1, $2, $3, $4, $5, 'PENDING_VERIFICATION')
     RETURNING id, original_name, mime_type, size_bytes, status, rejection_reason, object_key, created_at`,
    [row.tutorId, row.objectKey, row.originalName, row.mimeType, row.sizeBytes],
    client,
  );
  return rows[0];
}

export async function findDocument(id, client) {
  const { rows } = await query(
    `SELECT id, tutor_id, object_key, original_name, mime_type, size_bytes, status, rejection_reason, created_at
       FROM tutor_documents WHERE id = $1`,
    [id],
    client,
  );
  return rows[0] ?? null;
}

export async function deleteDocument(id, client) {
  await query(`DELETE FROM tutor_documents WHERE id = $1`, [id], client);
}

export async function listAdminTutors({ status, cursor, limit }) {
  const params = [config.pgcryptoKey];
  const where = ['TRUE'];
  if (status) {
    params.push(status);
    where.push(`t.status = $${params.length}`);
  }
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where.push(`(t.created_at, t.user_id) < ($${params.length - 1}::timestamptz, $${params.length}::bigint)`);
  }
  params.push(limit + 1);
  const { rows } = await query(
    `SELECT ${graphSelect}
       FROM tutors t
       JOIN users u ON u.id = t.user_id
       JOIN cities c ON c.id = t.city_id
      WHERE ${where.join(' AND ')}
      ORDER BY t.created_at DESC, t.user_id DESC
      LIMIT $${params.length}`,
    params,
  );
  return rows;
}

export async function moderateTutor(id, { status, rejectionReason, isActive }, client) {
  const sets = ['status = $2', 'rejection_reason = $3'];
  const params = [id, status, rejectionReason];
  if (isActive !== undefined) {
    params.push(isActive);
    sets.push(`is_active = $${params.length}`);
  }
  const { rows } = await query(
    `UPDATE tutors SET ${sets.join(', ')} WHERE user_id = $1 RETURNING user_id, status`,
    params,
    client,
  );
  return rows[0] ?? null;
}

export async function moderateDocument(id, status, rejectionReason, client) {
  const { rows } = await query(
    `UPDATE tutor_documents
        SET status = $2, rejection_reason = $3
      WHERE id = $1
      RETURNING id, tutor_id, original_name, mime_type, size_bytes, status, rejection_reason, object_key, created_at`,
    [id, status, rejectionReason],
    client,
  );
  return rows[0] ?? null;
}

export async function refreshDocumentsVerified(tutorId, client) {
  await query(
    `UPDATE tutors
        SET documents_verified = (
          EXISTS (SELECT 1 FROM tutor_documents d WHERE d.tutor_id = $1)
          AND NOT EXISTS (
            SELECT 1 FROM tutor_documents d
            WHERE d.tutor_id = $1 AND d.status <> 'VERIFIED'
          )
        )
      WHERE user_id = $1`,
    [tutorId],
    client,
  );
}

let dictVersionMemory = 0;

async function dictVersion() {
  const redis = getRedis();
  if (!redis) return String(dictVersionMemory);
  try {
    return (await redis.get('dict:version')) || '0';
  } catch (err) {
    logger.warn({ err: err.message }, 'dict cache read failed');
    return '0';
  }
}

export async function bumpDictionaries() {
  const redis = getRedis();
  dictVersionMemory += 1;
  if (!redis) return;
  try {
    await redis.incr('dict:version');
  } catch (err) {
    logger.warn({ err: err.message }, 'dict cache bump failed');
  }
}

export async function setPhotoUrl(userId, photoUrl, client) {
  await query(
    `UPDATE tutors SET photo_url = $2 WHERE user_id = $1`,
    [userId, photoUrl],
    client,
  );
}

export async function cachedJson(key, loader) {
  const redis = getRedis();
  const version = await dictVersion();
  const fullKey = `dict:${version}:${key}`;
  if (redis) {
    try {
      const hit = await redis.get(fullKey);
      if (hit) return JSON.parse(hit);
    } catch (err) {
      logger.warn({ err: err.message }, 'dict cache read failed');
    }
  }
  const value = await loader();
  if (redis) {
    try {
      await redis.set(fullKey, JSON.stringify(value), 'EX', 300);
    } catch (err) {
      logger.warn({ err: err.message }, 'dict cache write failed');
    }
  }
  return value;
}
