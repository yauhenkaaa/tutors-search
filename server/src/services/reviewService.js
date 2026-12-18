import { writeAudit } from '../audit.js';
import { REVIEW_NOT_ALLOWED_MESSAGE } from '../constants.js';
import { withTransaction } from '../db.js';
import { HttpError, translateDbError } from '../errors.js';
import { recalculateTutorRating } from '../jobs/rating.js';
import { mapAdminReview, mapReview } from '../presenters.js';
import * as reviews from '../repositories/reviews.js';
import * as tutors from '../repositories/tutors.js';

export async function createReview(studentId, tutorId, body, meta) {
  try {
    const id = await withTransaction(async (client) => {
      if (!(await tutors.isPublicTutor(tutorId))) {
        throw new HttpError(404, 'NOT_FOUND', 'Анкета не найдена');
      }
      if (await reviews.pairHasReview(studentId, tutorId, client)) {
        throw new HttpError(409, 'REVIEW_EXISTS', 'Отзыв этому преподавателю уже оставлен');
      }
      const booking = await reviews.latestCompletedBooking(studentId, tutorId, client);
      if (!booking) {
        throw new HttpError(403, 'REVIEW_NOT_ALLOWED', REVIEW_NOT_ALLOWED_MESSAGE);
      }
      const created = await reviews.insertReview({
        bookingId: booking.id,
        rating: body.rating,
        text: body.text,
      }, client);
      await recalculateTutorRating(tutorId, client);
      return created.id;
    });
    const row = await reviews.findReview(id);
    return mapReview(row);
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function updateReview(studentId, review, body) {
  if (review.is_deleted) throw new HttpError(404, 'NOT_FOUND', 'Отзыв не найден');
  if (Number(review.author_id) !== Number(studentId)) {
    throw new HttpError(403, 'FORBIDDEN', 'Чужой отзыв');
  }
  if (review.reply_body) throw new HttpError(409, 'REPLY_EXISTS', 'После ответа преподавателя отзыв нельзя изменить');
  try {
    await withTransaction(async (client) => {
      await reviews.updateReview(review.id, { rating: body.rating, text: body.text }, client);
      await recalculateTutorRating(review.tutor_id, client);
    });
    return mapReview(await reviews.findReview(review.id));
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function reply(tutorId, review, text) {
  if (!review || review.is_deleted) throw new HttpError(404, 'NOT_FOUND', 'Отзыв не найден');
  if (Number(review.tutor_id) !== Number(tutorId)) {
    throw new HttpError(403, 'FORBIDDEN', 'Чужой отзыв');
  }
  if (review.reply_body) throw new HttpError(409, 'REPLY_EXISTS', 'Ответ на отзыв уже существует');
  try {
    await withTransaction(async (client) => {
      await reviews.insertReply(review.id, tutorId, text, client);
    });
    const row = await reviews.findReview(review.id);
    return mapReview(row).reply;
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function hideReview(actor, reviewId, meta) {
  try {
    const row = await withTransaction(async (client) => {
      const existing = await reviews.findReview(reviewId, client);
      if (!existing || existing.is_deleted) throw new HttpError(404, 'NOT_FOUND', 'Отзыв не найден');
      await reviews.softDeleteReview(reviewId, client);
      await recalculateTutorRating(existing.tutor_id, client);
      await writeAudit({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'REVIEW_HIDDEN',
        entityType: 'review',
        entityId: reviewId,
        success: true,
        ip: meta.ip,
        userAgent: meta.userAgent,
        details: { tutor_id: existing.tutor_id },
      }, client);
      return reviews.findReview(reviewId, client);
    });
    return mapAdminReview(row);
  } catch (err) {
    throw translateDbError(err);
  }
}
