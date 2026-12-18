import { writeAudit } from '../audit.js';
import { hashPassword } from '../auth/passwords.js';
import { clearUserRevocation, revokeUser } from '../auth/tokens.js';
import { withTransaction } from '../db.js';
import { HttpError, translateDbError } from '../errors.js';
import { encodeCursor, iso, pageLimit, readTimeCursor } from '../http.js';
import { mapAdminAccount, mapAudit } from '../presenters.js';
import * as adminRepo from '../repositories/admin.js';
import * as bookings from '../repositories/bookings.js';
import * as users from '../repositories/users.js';

function cleanName(value) {
  const fullName = String(value ?? '').trim();
  if (fullName.length < 2 || fullName.length > 200) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Имя должно содержать от 2 до 200 символов');
  }
  return fullName;
}

export async function createAdmin(actor, body, meta) {
  try {
    const row = await withTransaction(async (client) => {
      const created = await users.insertUser({
        email: String(body.email).trim().toLowerCase(),
        passwordHash: await hashPassword(body.password),
        role: 'ADMIN',
        fullName: cleanName(body.full_name),
        phone: body.phone ?? null,
      }, client);
      await writeAudit({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'ADMIN_CREATED',
        entityType: 'user',
        entityId: created.id,
        success: true,
        ip: meta.ip,
        userAgent: meta.userAgent,
        details: { email: created.email },
      }, client);
      return adminRepo.findAdmin(created.id, client);
    });
    return mapAdminAccount(row);
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function updateAdmin(actor, id, body, meta) {
  try {
    const row = await withTransaction(async (client) => {
      const existing = await adminRepo.findAdmin(id, client);
      if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Администратор не найден');
      const fields = {};
      if (body.full_name != null) fields.fullName = cleanName(body.full_name);
      if ('phone' in body) fields.phone = body.phone;
      if (body.status) fields.status = body.status;
      if (body.password) fields.passwordHash = await hashPassword(body.password);
      await users.updateUserFields(id, fields, client);
      if (body.status === 'BLOCKED') await revokeUser(id);
      if (body.status === 'ACTIVE') await clearUserRevocation(id);
      await writeAudit({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'ADMIN_UPDATED',
        entityType: 'user',
        entityId: id,
        success: true,
        ip: meta.ip,
        userAgent: meta.userAgent,
        details: { status: body.status ?? null, password_changed: Boolean(body.password) },
      }, client);
      return adminRepo.findAdmin(id, client);
    });
    return mapAdminAccount(row);
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function revokeAdmin(actor, id, meta) {
  const existing = await adminRepo.findAdmin(id);
  if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Администратор не найден');
  if (existing.status !== 'BLOCKED') await users.setUserStatus(id, 'BLOCKED');
  await revokeUser(id);
  await writeAudit({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ADMIN_REVOKED',
    entityType: 'user',
    entityId: id,
    success: true,
    ip: meta.ip,
    userAgent: meta.userAgent,
    details: {},
  });
}

export async function getSettings() {
  const row = await bookings.getSettings();
  return { cancel_before_hours: Number(row.cancel_before_hours) };
}

export async function updateSettings(actor, hours, meta) {
  const row = await bookings.updateSettings(hours);
  await writeAudit({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'SETTINGS_UPDATED',
    entityType: 'settings',
    entityId: 1,
    success: true,
    ip: meta.ip,
    userAgent: meta.userAgent,
    details: { cancel_before_hours: hours },
  });
  return { cancel_before_hours: Number(row.cancel_before_hours) };
}

export async function analytics(query) {
  const from = String(query.from);
  const to = String(query.to);
  if (to < from) throw new HttpError(422, 'DOMAIN_RULE', 'Конец периода раньше начала');
  const data = await adminRepo.loadAnalytics(from, to);
  const searches = Number(data.counts.searches) || 0;
  const bookingsTotal = Number(data.counts.bookings_total) || 0;
  return {
    from,
    to,
    users_total: Number(data.roles.total) || 0,
    users_by_role: {
      STUDENT: Number(data.roles.student) || 0,
      TUTOR: Number(data.roles.tutor) || 0,
      ADMIN: Number(data.roles.admin) || 0,
      OWNER: Number(data.roles.owner) || 0,
    },
    registrations: Number(data.counts.registrations) || 0,
    bookings_by_status: {
      PENDING: Number(data.counts.bookings_pending) || 0,
      CONFIRMED: Number(data.counts.bookings_confirmed) || 0,
      REJECTED: Number(data.counts.bookings_rejected) || 0,
      CANCELLED: Number(data.counts.bookings_cancelled) || 0,
      COMPLETED: Number(data.counts.bookings_completed) || 0,
    },
    search_to_booking_conversion: searches === 0 ? 0 : bookingsTotal / searches,
    dau: Number(data.dau) || 0,
    mau: Number(data.mau) || 0,
  };
}

export async function auditLog(query) {
  if (query.from && query.to && new Date(query.to) < new Date(query.from)) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Конец интервала раньше начала');
  }
  const limit = pageLimit(query.limit);
  const rows = await adminRepo.listAudit({
    actorId: query.actor_id ?? null,
    action: query.action ?? null,
    entityType: query.entity_type ?? null,
    from: query.from ?? null,
    to: query.to ?? null,
    cursor: readTimeCursor(query.cursor),
    limit,
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(mapAudit),
    next_cursor: hasMore ? encodeCursor({ t: iso(last.occurred_at), id: Number(last.id) }) : null,
  };
}
