import { config } from '../config.js';
import { query } from '../db.js';
import { logger } from '../logger.js';

const kinds = {
  subjects: { table: 'subjects', hasCity: false },
  cities: { table: 'cities', hasCity: false },
  'metro-stations': { table: 'metro_stations', hasCity: true },
  categories: { table: 'prep_categories', hasCity: false },
};

export function dictionaryKind(kind) {
  return kinds[kind] ?? null;
}

export async function listSubjects() {
  const { rows } = await query(`SELECT id, name FROM subjects ORDER BY name, id`);
  return rows;
}

export async function listCities() {
  const { rows } = await query(
    `SELECT id, name, latitude, longitude FROM cities ORDER BY name, id`,
  );
  return rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    latitude: row.latitude == null ? null : Number(row.latitude),
    longitude: row.longitude == null ? null : Number(row.longitude),
  }));
}

export async function listCategories() {
  const { rows } = await query(`SELECT id, name FROM prep_categories ORDER BY name, id`);
  return rows;
}

export async function listMetro(cityId) {
  const params = [];
  let where = '';
  if (cityId) {
    params.push(cityId);
    where = 'WHERE city_id = $1';
  }
  const { rows } = await query(
    `SELECT id, name, city_id FROM metro_stations ${where} ORDER BY name, id`,
    params,
  );
  return rows;
}

export async function findContentPage(slug) {
  const { rows } = await query(
    `SELECT slug, title, body, updated_at FROM content_pages WHERE slug = $1`,
    [slug],
  );
  return rows[0] ?? null;
}

export async function insertDictionary(kind, { name, cityId }) {
  const meta = kinds[kind];
  if (meta.hasCity) {
    const { rows } = await query(
      `INSERT INTO metro_stations (city_id, name) VALUES ($1, $2) RETURNING id, name, city_id`,
      [cityId, name],
    );
    return rows[0];
  }
  const { rows } = await query(
    `INSERT INTO ${meta.table} (name) VALUES ($1) RETURNING id, name`,
    [name],
  );
  return rows[0];
}

export async function updateDictionary(kind, id, { name, cityId }) {
  const meta = kinds[kind];
  if (meta.hasCity) {
    const { rows } = await query(
      `UPDATE metro_stations SET name = $2, city_id = $3 WHERE id = $1 RETURNING id, name, city_id`,
      [id, name, cityId],
    );
    return rows[0] ?? null;
  }
  const { rows } = await query(
    `UPDATE ${meta.table} SET name = $2 WHERE id = $1 RETURNING id, name`,
    [id, name],
  );
  return rows[0] ?? null;
}

export async function findDictionary(kind, id) {
  const meta = kinds[kind];
  if (!meta) return null;
  if (meta.hasCity) {
    const { rows } = await query(`SELECT id, name, city_id FROM metro_stations WHERE id = $1`, [id]);
    return rows[0] ?? null;
  }
  const { rows } = await query(`SELECT id, name FROM ${meta.table} WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function deleteDictionary(kind, id) {
  const meta = kinds[kind];
  const { rowCount } = await query(`DELETE FROM ${meta.table} WHERE id = $1`, [id]);
  return rowCount > 0;
}

export async function metroInUse(id) {
  const { rows } = await query(
    `SELECT 1 FROM tutor_metro WHERE metro_station_id = $1 LIMIT 1`,
    [id],
  );
  return Boolean(rows[0]);
}

export async function listAudit({ actorId, action, entityType, from, to, cursor, limit }) {
  const params = [];
  const where = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };
  if (actorId) where.push(`actor_id = ${add(actorId)}`);
  if (action) where.push(`action = ${add(action)}`);
  if (entityType) where.push(`entity_type = ${add(entityType)}`);
  if (from) where.push(`occurred_at >= ${add(from)}::timestamptz`);
  if (to) where.push(`occurred_at < ${add(to)}::timestamptz`);
  if (cursor) {
    where.push(`(occurred_at, id) < (${add(cursor.t)}::timestamptz, ${add(cursor.id)}::bigint)`);
  }
  params.push(limit + 1);
  const { rows } = await query(
    `SELECT id, occurred_at, actor_id, actor_role, action, entity_type, entity_id, ip::text AS ip, user_agent, details
       FROM audit_logs
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY occurred_at DESC, id DESC
      LIMIT $${params.length}`,
    params,
  );
  return rows;
}

const liveAnalyticsSql = `
  SELECT
    (SELECT COUNT(*)::int FROM users
      WHERE (created_at AT TIME ZONE 'UTC')::date BETWEEN $1::date AND $2::date) AS registrations,
    (SELECT COUNT(*)::int FROM bookings
      WHERE (created_at AT TIME ZONE 'UTC')::date BETWEEN $1::date AND $2::date) AS bookings_total,
    (SELECT COUNT(*)::int FROM bookings
      WHERE status = 'PENDING' AND (created_at AT TIME ZONE 'UTC')::date BETWEEN $1::date AND $2::date) AS bookings_pending,
    (SELECT COUNT(*)::int FROM bookings
      WHERE status = 'CONFIRMED' AND (created_at AT TIME ZONE 'UTC')::date BETWEEN $1::date AND $2::date) AS bookings_confirmed,
    (SELECT COUNT(*)::int FROM bookings
      WHERE status = 'REJECTED' AND (created_at AT TIME ZONE 'UTC')::date BETWEEN $1::date AND $2::date) AS bookings_rejected,
    (SELECT COUNT(*)::int FROM bookings
      WHERE status = 'CANCELLED' AND (created_at AT TIME ZONE 'UTC')::date BETWEEN $1::date AND $2::date) AS bookings_cancelled,
    (SELECT COUNT(*)::int FROM bookings
      WHERE status = 'COMPLETED' AND (created_at AT TIME ZONE 'UTC')::date BETWEEN $1::date AND $2::date) AS bookings_completed,
    (SELECT COALESCE(SUM(search_count), 0)::int FROM search_events
      WHERE day BETWEEN $1::date AND $2::date) AS searches
`;

async function periodCounts(from, to, source) {
  if (source === 'live') {
    const { rows } = await query(liveAnalyticsSql, [from, to]);
    return rows[0];
  }
  const { rows } = await query(
    `SELECT
        COALESCE(SUM(registrations), 0)::int AS registrations,
        COALESCE(SUM(bookings_total), 0)::int AS bookings_total,
        COALESCE(SUM(bookings_pending), 0)::int AS bookings_pending,
        COALESCE(SUM(bookings_confirmed), 0)::int AS bookings_confirmed,
        COALESCE(SUM(bookings_rejected), 0)::int AS bookings_rejected,
        COALESCE(SUM(bookings_cancelled), 0)::int AS bookings_cancelled,
        COALESCE(SUM(bookings_completed), 0)::int AS bookings_completed,
        COALESCE(SUM(searches), 0)::int AS searches
       FROM analytics_daily
      WHERE day >= $1::date AND day <= $2::date`,
    [from, to],
  );
  return rows[0];
}

export async function loadAnalytics(from, to) {
  let counts;
  try {
    await query('REFRESH MATERIALIZED VIEW analytics_daily');
    const size = await query('SELECT COUNT(*)::int AS n FROM analytics_daily');
    const users = await query('SELECT COUNT(*)::int AS n FROM users');
    if (size.rows[0].n === 0 && users.rows[0].n > 0) {
      counts = await periodCounts(from, to, 'live');
    } else {
      counts = await periodCounts(from, to, 'view');
    }
  } catch (err) {
    logger.warn({ err: err.message }, 'analytics view unavailable, using live aggregate');
    counts = await periodCounts(from, to, 'live');
  }
  const roles = await query(
    `SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE role = 'STUDENT')::int AS student,
        COUNT(*) FILTER (WHERE role = 'TUTOR')::int AS tutor,
        COUNT(*) FILTER (WHERE role = 'ADMIN')::int AS admin,
        COUNT(*) FILTER (WHERE role = 'OWNER')::int AS owner
       FROM users`,
  );
  const dau = await query(
    `SELECT COUNT(DISTINCT actor_id)::int AS n
       FROM audit_logs
      WHERE actor_id IS NOT NULL
        AND occurred_at >= $1::date
        AND occurred_at < $1::date + interval '1 day'`,
    [to],
  );
  const mau = await query(
    `SELECT COUNT(DISTINCT actor_id)::int AS n
       FROM audit_logs
      WHERE actor_id IS NOT NULL
        AND occurred_at >= $1::date - interval '29 days'
        AND occurred_at < $1::date + interval '1 day'`,
    [to],
  );
  return { counts, roles: roles.rows[0], dau: dau.rows[0].n, mau: mau.rows[0].n };
}

export async function findAdmin(id, client) {
  const { rows } = await query(
    `SELECT id, email, role, status, full_name, created_at,
            CASE WHEN phone_encrypted IS NULL THEN NULL
                 ELSE pgp_sym_decrypt(phone_encrypted, $2)
            END AS phone
       FROM users
      WHERE id = $1 AND role = 'ADMIN'`,
    [id, config.pgcryptoKey],
    client,
  );
  return rows[0] ?? null;
}

export async function participant(userId) {
  const { rows } = await query(
    `SELECT id, email, role, status, full_name,
            CASE WHEN phone_encrypted IS NULL THEN NULL
                 ELSE pgp_sym_decrypt(phone_encrypted, $2)
            END AS phone
       FROM users WHERE id = $1`,
    [userId, config.pgcryptoKey],
  );
  return rows[0] ?? null;
}
