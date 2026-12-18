import { query } from './db.js';

function sanitize(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    value.forEach(sanitize);
    return value;
  }
  for (const key of Object.keys(value)) {
    if (/password|secret|token|authorization|pgcrypto|cookie/i.test(key)) {
      delete value[key];
    } else if (value[key] && typeof value[key] === 'object') {
      sanitize(value[key]);
    }
  }
  return value;
}

export async function writeAudit(entry, client) {
  const details = sanitize({
    ...(entry.details || {}),
    success: entry.success === true,
  });
  const entityId = entry.entityId == null ? null : String(entry.entityId);
  await query(
    `INSERT INTO audit_logs
      (actor_id, actor_role, action, entity_type, entity_id, ip, user_agent, details)
     VALUES ($1, $2, $3, $4, $5, $6::inet, $7, $8::jsonb)`,
    [
      entry.actorId ?? null,
      entry.actorRole ?? null,
      entry.action,
      entry.entityType ?? null,
      entityId,
      entry.ip || null,
      entry.userAgent ? String(entry.userAgent).slice(0, 512) : null,
      JSON.stringify(details),
    ],
    client,
  );
}
