import { writeAudit } from '../audit.js';
import { withTransaction } from '../db.js';
import { HttpError, translateDbError } from '../errors.js';
import { encodeCursor, iso, pageLimit, readTimeCursor } from '../http.js';
import { mapBooking } from '../presenters.js';
import * as bookings from '../repositories/bookings.js';
import * as tutors from '../repositories/tutors.js';

function page(rows, limit) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return {
    items: items.map(mapBooking),
    next_cursor: hasMore ? encodeCursor({ t: iso(last.created_at), id: Number(last.id) }) : null,
  };
}

export async function createBooking(studentId, body, meta) {
  try {
    const row = await withTransaction(async (client) => {
      const slot = await tutors.lockSlot(body.slot_id, client);
      if (!slot) throw new HttpError(404, 'NOT_FOUND', 'Слот не найден');
      if (Number(slot.tutor_id) === Number(studentId)) {
        throw new HttpError(403, 'FORBIDDEN', 'Нельзя записаться на собственный слот');
      }
      const tutor = await bookings.tutorPrice(slot.tutor_id, client);
      const tutorActive = await bookings.userActive(slot.tutor_id, client);
      if (!tutor || tutor.status !== 'APPROVED' || tutor.is_active !== true || !tutorActive) {
        throw new HttpError(404, 'NOT_FOUND', 'Анкета не опубликована');
      }
      if (slot.status !== 'free') throw new HttpError(409, 'SLOT_TAKEN', 'Слот уже занят');
      if (!(await bookings.tutorTeaches(slot.tutor_id, body.subject_id, client))) {
        throw new HttpError(422, 'DOMAIN_RULE', 'Преподаватель не ведёт выбранный предмет');
      }
      const created = await bookings.insertBooking({
        studentId,
        tutorId: slot.tutor_id,
        slotId: slot.id,
        subjectId: body.subject_id,
        price: tutor.price_per_hour,
      }, client);
      await bookings.insertChat(created.id, client);
      await writeAudit({
        actorId: studentId,
        actorRole: 'STUDENT',
        action: 'BOOKING_CREATED',
        entityType: 'booking',
        entityId: created.id,
        success: true,
        ip: meta.ip,
        userAgent: meta.userAgent,
        details: { slot_id: body.slot_id, subject_id: body.subject_id },
      }, client);
      return bookings.findBooking(created.id, client);
    });
    return mapBooking(row);
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function listForStudent(studentId, query) {
  const limit = pageLimit(query.limit);
  const rows = await bookings.listBookings({
    studentId,
    status: query.status || null,
    cursor: readTimeCursor(query.cursor),
    limit,
  });
  return page(rows, limit);
}

export async function listForTutor(tutorId, query) {
  const limit = pageLimit(query.limit);
  const rows = await bookings.listBookings({
    tutorId,
    status: query.status || null,
    cursor: readTimeCursor(query.cursor),
    limit,
  });
  return page(rows, limit);
}

export async function decide(tutorId, bookingId, body, meta) {
  try {
    const row = await withTransaction(async (client) => {
      const locked = await bookings.lockBooking(bookingId, client);
      if (!locked) throw new HttpError(404, 'NOT_FOUND', 'Заявка не найдена');
      if (Number(locked.tutor_id) !== Number(tutorId)) {
        throw new HttpError(403, 'FORBIDDEN', 'Чужая заявка');
      }
      let next = null;
      let reason = null;
      if (body.action === 'confirm') {
        if (locked.status !== 'PENDING') throw new HttpError(409, 'INVALID_TRANSITION', 'Подтвердить можно только заявку в статусе PENDING');
        next = 'CONFIRMED';
      } else if (body.action === 'reject') {
        if (locked.status !== 'PENDING') throw new HttpError(409, 'INVALID_TRANSITION', 'Отклонить можно только заявку в статусе PENDING');
        next = 'REJECTED';
        reason = body.rejection_reason;
      } else if (body.action === 'complete') {
        if (locked.status !== 'CONFIRMED') throw new HttpError(409, 'INVALID_TRANSITION', 'Отметить проведение можно только у подтверждённой заявки');
        if (!(await bookings.slotStarted(locked.slot_id, client))) {
          throw new HttpError(409, 'INVALID_TRANSITION', 'Отметить проведение можно только после начала слота');
        }
        next = 'COMPLETED';
      } else {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Неизвестное действие');
      }
      await bookings.updateBookingStatus(locked.id, next, reason, client);
      await writeAudit({
        actorId: tutorId,
        actorRole: 'TUTOR',
        action: 'BOOKING_UPDATED',
        entityType: 'booking',
        entityId: locked.id,
        success: true,
        ip: meta.ip,
        userAgent: meta.userAgent,
        details: { from: locked.status, to: next },
      }, client);
      return bookings.findBooking(locked.id, client);
    });
    return mapBooking(row);
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function cancel(studentId, bookingId, meta) {
  try {
    const row = await withTransaction(async (client) => {
      const locked = await bookings.lockBooking(bookingId, client);
      if (!locked) throw new HttpError(404, 'NOT_FOUND', 'Заявка не найдена');
      if (Number(locked.student_id) !== Number(studentId)) {
        throw new HttpError(403, 'FORBIDDEN', 'Чужая заявка');
      }
      if (locked.status !== 'PENDING' && locked.status !== 'CONFIRMED') {
        throw new HttpError(409, 'INVALID_TRANSITION', 'Эту заявку уже нельзя отменить');
      }
      const window = await bookings.cancelTooLate(locked.slot_id, client);
      if (window.too_late) {
        throw new HttpError(422, 'CANCEL_WINDOW', `Отмена возможна не позднее чем за ${window.hours} ч до начала`);
      }
      await bookings.updateBookingStatus(locked.id, 'CANCELLED', null, client);
      await writeAudit({
        actorId: studentId,
        actorRole: 'STUDENT',
        action: 'BOOKING_CANCELLED',
        entityType: 'booking',
        entityId: locked.id,
        success: true,
        ip: meta.ip,
        userAgent: meta.userAgent,
        details: { from: locked.status, to: 'CANCELLED' },
      }, client);
      return bookings.findBooking(locked.id, client);
    });
    return mapBooking(row);
  } catch (err) {
    throw translateDbError(err);
  }
}
