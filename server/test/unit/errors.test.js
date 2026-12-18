import { describe, expect, it } from 'vitest';
import { HttpError, normalizeError, translateDbError } from '../../src/errors.js';

function dbError(code, extra = {}) {
  return Object.assign(new Error(extra.message || code), { code, ...extra });
}

describe('translateDbError', () => {
  it('returns an HttpError unchanged', () => {
    const err = new HttpError(409, 'SLOT_TAKEN', 'Слот уже занят');
    expect(translateDbError(err)).toBe(err);
  });

  it('maps an overlapping slot to 409', () => {
    expect(translateDbError(dbError('23P01', { constraint: 'time_slots_no_overlap' }))).toMatchObject({
      status: 409,
      code: 'SLOT_OVERLAP',
    });
  });

  it.each([
    ['users_email_key', 'EMAIL_TAKEN'],
    ['booking_slot_lock_pkey', 'SLOT_TAKEN'],
    ['bookings_slot_created_key', 'SLOT_TAKEN'],
    ['reviews_booking_id_key', 'REVIEW_EXISTS'],
    ['review_replies_pkey', 'REPLY_EXISTS'],
    ['cities_name_key', 'NAME_TAKEN'],
    ['other_key', 'CONFLICT'],
  ])('maps unique violation %s to %s', (constraint, code) => {
    expect(translateDbError(dbError('23505', { constraint }))).toMatchObject({ status: 409, code });
  });

  it('maps foreign key and check failures', () => {
    expect(translateDbError(dbError('23503'))).toMatchObject({ status: 409, code: 'IN_USE' });
    expect(translateDbError(dbError('23514'))).toMatchObject({ status: 422, code: 'CHECK_FAILED' });
  });

  it('maps the review and cancel messages raised by the database', () => {
    expect(translateDbError(dbError('P0001', {
      message: 'Оставить отзыв можно только после проведенного занятия',
    }))).toMatchObject({
      status: 403,
      code: 'REVIEW_NOT_ALLOWED',
      message: 'Оставить отзыв можно только после проведенного занятия',
    });
    expect(translateDbError(dbError('P0001', {
      message: 'Отмена возможна не позднее чем за 12 ч до начала',
    }))).toMatchObject({ status: 422, code: 'CANCEL_WINDOW' });
    expect(translateDbError(dbError('P0001', {
      message: 'Недопустимый переход статуса заявки: PENDING -> COMPLETED',
    }))).toMatchObject({ status: 409, code: 'INVALID_TRANSITION' });
    expect(translateDbError(dbError('P0001', {
      message: 'Слот уже занят другой заявкой',
    }))).toMatchObject({ status: 409, code: 'SLOT_TAKEN' });
  });

  it('returns an unknown database error unchanged', () => {
    const err = dbError('XX000');
    expect(translateDbError(err)).toBe(err);
    expect(translateDbError(new Error('plain'))).toBeInstanceOf(Error);
  });
});

describe('normalizeError', () => {
  it('keeps an HttpError', () => {
    const err = new HttpError(404, 'NOT_FOUND', 'Нет');
    expect(normalizeError(err)).toBe(err);
  });

  it('maps invalid JSON and oversized uploads', () => {
    expect(normalizeError({ type: 'entity.parse.failed' })).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    });
    expect(normalizeError({ message: 'File too large' })).toMatchObject({
      status: 422,
      code: 'FILE_TOO_LARGE',
    });
  });

  it('maps validator errors onto the error object', () => {
    const err = normalizeError({
      status: 400,
      errors: [{ path: '/body/full_name', message: 'Обязательное поле', errorCode: 'required' }],
    });
    expect(err).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    expect(err.details[0]).toEqual({
      field: 'full_name',
      message: 'Обязательное поле',
      code: 'required',
    });
  });

  it.each([
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [405, 'METHOD_NOT_ALLOWED'],
  ])('maps status %s to %s', (status, code) => {
    expect(normalizeError({ status })).toMatchObject({ status, code });
  });

  it('hides unexpected failures as an internal error', () => {
    expect(normalizeError(new Error('boom'))).toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Внутренняя ошибка',
    });
  });
});
