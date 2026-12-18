import { HttpError } from '../errors.js';
import { asyncHandler } from '../http.js';
import { findBooking } from '../repositories/bookings.js';
import { findChat } from '../repositories/chats.js';
import { findReview } from '../repositories/reviews.js';
import { findDocument, findSlot } from '../repositories/tutors.js';

function idOf(req) {
  return Number(req.params.id);
}

export const ownSlot = asyncHandler(async (req, _res, next) => {
  const slot = await findSlot(idOf(req));
  if (!slot) throw new HttpError(404, 'NOT_FOUND', 'Слот не найден');
  if (Number(slot.tutor_id) !== Number(req.user.id)) {
    throw new HttpError(403, 'FORBIDDEN', 'Чужой слот');
  }
  req.slot = slot;
  next();
});

export const ownDocument = asyncHandler(async (req, _res, next) => {
  const document = await findDocument(idOf(req));
  if (!document) throw new HttpError(404, 'NOT_FOUND', 'Документ не найден');
  if (Number(document.tutor_id) !== Number(req.user.id)) {
    throw new HttpError(403, 'FORBIDDEN', 'Чужой документ');
  }
  req.document = document;
  next();
});

export function ownBooking(side) {
  return asyncHandler(async (req, _res, next) => {
    const booking = await findBooking(idOf(req));
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Заявка не найдена');
    const ownerId = side === 'student' ? booking.student_id : booking.tutor_id;
    if (Number(ownerId) !== Number(req.user.id)) {
      throw new HttpError(403, 'FORBIDDEN', 'Чужая заявка');
    }
    req.booking = booking;
    next();
  });
}

async function loadReview(req) {
  const review = await findReview(idOf(req));
  if (!review || review.is_deleted) throw new HttpError(404, 'NOT_FOUND', 'Отзыв не найден');
  return review;
}

export const ownStudentReview = asyncHandler(async (req, _res, next) => {
  const review = await loadReview(req);
  if (Number(review.author_id) !== Number(req.user.id)) {
    throw new HttpError(403, 'FORBIDDEN', 'Чужой отзыв');
  }
  req.review = review;
  next();
});

export const ownTutorReview = asyncHandler(async (req, _res, next) => {
  const review = await loadReview(req);
  if (Number(review.tutor_id) !== Number(req.user.id)) {
    throw new HttpError(403, 'FORBIDDEN', 'Чужой отзыв');
  }
  req.review = review;
  next();
});

export const ownChat = asyncHandler(async (req, _res, next) => {
  const chat = await findChat(idOf(req));
  if (!chat) throw new HttpError(404, 'NOT_FOUND', 'Чат не найден');
  const participant = Number(chat.student_id) === Number(req.user.id)
    || Number(chat.tutor_id) === Number(req.user.id);
  if (!participant) throw new HttpError(403, 'FORBIDDEN', 'Чужой чат');
  req.chat = chat;
  next();
});
