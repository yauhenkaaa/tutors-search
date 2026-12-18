import { writeAudit } from '../audit.js';
import { hashPassword } from '../auth/passwords.js';
import { clearUserRevocation, revokeUser } from '../auth/tokens.js';
import { withTransaction } from '../db.js';
import { HttpError, translateDbError } from '../errors.js';
import { encodeCursor, iso, pageLimit, readTimeCursor } from '../http.js';
import { mapAdminTutor, mapDocument, mapUserModeration } from '../presenters.js';
import * as adminRepo from '../repositories/admin.js';
import * as tutors from '../repositories/tutors.js';
import * as users from '../repositories/users.js';
import { hideReview } from './reviewService.js';

function cleanName(value) {
  const fullName = String(value ?? '').trim();
  if (fullName.length < 2 || fullName.length > 200) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Имя должно содержать от 2 до 200 символов');
  }
  return fullName;
}

function assertCanModerate(actor, target) {
  if (!target) throw new HttpError(404, 'NOT_FOUND', 'Пользователь не найден');
  if (Number(target.id) === Number(actor.id)) {
    throw new HttpError(403, 'FORBIDDEN', 'Нельзя изменить блокировку собственной учётной записи');
  }
  if (target.role === 'OWNER') throw new HttpError(403, 'FORBIDDEN', 'Учётную запись владельца блокировать нельзя');
  if (actor.role === 'ADMIN' && target.role !== 'STUDENT' && target.role !== 'TUTOR') {
    throw new HttpError(403, 'FORBIDDEN', 'Администратор может блокировать только учеников и преподавателей');
  }
}

export async function listTutors(actor, query, meta) {
  const limit = pageLimit(query.limit);
  const rows = await tutors.listAdminTutors({
    status: query.status || null,
    cursor: readTimeCursor(query.cursor),
    limit,
  });
  await writeAudit({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PII_READ',
    entityType: 'tutor',
    entityId: null,
    success: true,
    ip: meta.ip,
    userAgent: meta.userAgent,
    details: { scope: 'tutor_queue', status: query.status || null },
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(mapAdminTutor),
    next_cursor: hasMore ? encodeCursor({ t: iso(last.created_at), id: Number(last.id) }) : null,
  };
}

export async function moderateTutor(actor, tutorId, body, meta) {
  try {
    await withTransaction(async (client) => {
      const existing = await tutors.findTutorRow(tutorId, client);
      if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Анкета не найдена');
      const reason = body.status === 'REJECTED' ? body.rejection_reason : null;
      await tutors.moderateTutor(tutorId, {
        status: body.status,
        rejectionReason: reason,
        isActive: body.is_active,
      }, client);
      await writeAudit({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'TUTOR_MODERATED',
        entityType: 'tutor',
        entityId: tutorId,
        success: true,
        ip: meta.ip,
        userAgent: meta.userAgent,
        details: { from: existing.status, to: body.status },
      }, client);
    });
    const graph = await tutors.findTutorGraph(tutorId);
    return mapAdminTutor(graph);
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function moderateDocument(actor, documentId, body, meta) {
  try {
    const row = await withTransaction(async (client) => {
      const reason = body.status === 'REJECTED' ? body.rejection_reason : null;
      const updated = await tutors.moderateDocument(documentId, body.status, reason, client);
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Документ не найден');
      await tutors.refreshDocumentsVerified(updated.tutor_id, client);
      await writeAudit({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'DOCUMENT_MODERATED',
        entityType: 'document',
        entityId: documentId,
        success: true,
        ip: meta.ip,
        userAgent: meta.userAgent,
        details: { status: body.status, tutor_id: updated.tutor_id },
      }, client);
      return updated;
    });
    return mapDocument(row);
  } catch (err) {
    throw translateDbError(err);
  }
}

export function removeReview(actor, reviewId, meta) {
  return hideReview(actor, reviewId, meta);
}

function dictionaryName(name) {
  const value = String(name ?? '').trim();
  if (value.length < 1 || value.length > 120) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Имя справочника должно быть от 1 до 120 символов');
  }
  return value;
}

export async function createDictionary(kind, body) {
  const meta = adminRepo.dictionaryKind(kind);
  if (!meta) throw new HttpError(404, 'NOT_FOUND', 'Неизвестный справочник');
  if (meta.hasCity && body.city_id == null) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Для станции метро нужен city_id');
  }
  if (!meta.hasCity && body.city_id != null) {
    throw new HttpError(422, 'DOMAIN_RULE', 'city_id допустим только для станций метро');
  }
  if (meta.hasCity && !(await tutors.cityExists(body.city_id))) {
    throw new HttpError(422, 'UNKNOWN_REFERENCE', 'Неизвестный город');
  }
  try {
    const row = await adminRepo.insertDictionary(kind, {
      name: dictionaryName(body.name),
      cityId: body.city_id ?? null,
    });
    await tutors.bumpDictionaries();
    return {
      id: Number(row.id),
      kind,
      name: row.name,
      city_id: row.city_id == null ? null : Number(row.city_id),
    };
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function updateDictionary(kind, id, body) {
  const meta = adminRepo.dictionaryKind(kind);
  if (!meta) throw new HttpError(404, 'NOT_FOUND', 'Неизвестный справочник');
  if (meta.hasCity && body.city_id == null) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Для станции метро нужен city_id');
  }
  if (!meta.hasCity && body.city_id != null) {
    throw new HttpError(422, 'DOMAIN_RULE', 'city_id допустим только для станций метро');
  }
  if (meta.hasCity && !(await tutors.cityExists(body.city_id))) {
    throw new HttpError(422, 'UNKNOWN_REFERENCE', 'Неизвестный город');
  }
  const name = dictionaryName(body.name);
  try {
    const current = await adminRepo.findDictionary(kind, id);
    if (!current) throw new HttpError(404, 'NOT_FOUND', 'Элемент справочника не найден');
    if (meta.hasCity && Number(current.city_id) !== Number(body.city_id) && await adminRepo.metroInUse(id)) {
      throw new HttpError(409, 'IN_USE', 'Станция привязана к анкетам, город менять нельзя');
    }
    const row = await adminRepo.updateDictionary(kind, id, { name, cityId: body.city_id ?? null });
    await tutors.bumpDictionaries();
    return {
      id: Number(row.id),
      kind,
      name: row.name,
      city_id: row.city_id == null ? null : Number(row.city_id),
    };
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function deleteDictionary(kind, id) {
  const meta = adminRepo.dictionaryKind(kind);
  if (!meta) throw new HttpError(404, 'NOT_FOUND', 'Неизвестный справочник');
  const current = await adminRepo.findDictionary(kind, id);
  if (!current) throw new HttpError(404, 'NOT_FOUND', 'Элемент справочника не найден');
  try {
    await adminRepo.deleteDictionary(kind, id);
    await tutors.bumpDictionaries();
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function blockUser(actor, userId, body, meta) {
  const target = await users.findAuthUser(userId);
  assertCanModerate(actor, target);
  const updated = await users.setUserStatus(userId, 'BLOCKED');
  await revokeUser(userId);
  await writeAudit({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'USER_BLOCKED',
    entityType: 'user',
    entityId: userId,
    success: true,
    ip: meta.ip,
    userAgent: meta.userAgent,
    details: { reason: body.reason, blocked_until: body.blocked_until ?? null },
  });
  return mapUserModeration(updated, body.blocked_until ?? null);
}

export async function unblockUser(actor, userId, body, meta) {
  const target = await users.findAuthUser(userId);
  assertCanModerate(actor, target);
  const updated = await users.setUserStatus(userId, 'ACTIVE');
  await clearUserRevocation(userId);
  await writeAudit({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'USER_UNBLOCKED',
    entityType: 'user',
    entityId: userId,
    success: true,
    ip: meta.ip,
    userAgent: meta.userAgent,
    details: { reason: body?.reason ?? null },
  });
  return mapUserModeration(updated, null);
}

export async function getCase(actor, bookingId, meta) {
  const { findBooking } = await import('../repositories/bookings.js');
  const { findChatByBooking, listAllMessages } = await import('../repositories/chats.js');
  const { mapBooking, mapMessage } = await import('../presenters.js');
  const booking = await findBooking(bookingId);
  if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Заявка не найдена');
  const student = await adminRepo.participant(booking.student_id);
  const tutor = await adminRepo.participant(booking.tutor_id);
  const chat = await findChatByBooking(booking.id);
  const messages = chat ? await listAllMessages(chat.id) : [];
  await writeAudit({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'CASE_VIEWED',
    entityType: 'booking',
    entityId: booking.id,
    success: true,
    ip: meta.ip,
    userAgent: meta.userAgent,
    details: { chat_id: chat?.id ?? null },
  });
  return {
    booking: mapBooking(booking),
    student: {
      id: Number(student.id),
      email: student.email,
      phone: student.phone ?? null,
      full_name: student.full_name,
      role: 'STUDENT',
      status: student.status,
    },
    tutor: {
      id: Number(tutor.id),
      email: tutor.email,
      phone: tutor.phone ?? null,
      full_name: tutor.full_name,
      role: 'TUTOR',
      status: tutor.status,
    },
    messages: messages.map(mapMessage),
  };
}
