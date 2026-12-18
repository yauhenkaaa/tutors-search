import { describe, expect, it } from 'vitest';
import {
  decodeCursor,
  encodeCursor,
  iso,
  pageLimit,
  readTimeCursor,
  requestMeta,
  sendError,
} from '../../src/http.js';

describe('http helpers', () => {
  it('round-trips a cursor and rejects a broken one', () => {
    const encoded = encodeCursor({ sort: 'price_asc', v: 40, id: 7 });
    expect(decodeCursor(encoded)).toEqual({ sort: 'price_asc', v: 40, id: 7 });
    expect(() => decodeCursor('@@@')).toThrow(expect.objectContaining({
      status: 400,
      code: 'INVALID_CURSOR',
    }));
  });

  it('reads a time cursor and rejects a cursor without an id', () => {
    const encoded = encodeCursor({ t: '2026-12-01T10:00:00.000Z', id: 4 });
    expect(readTimeCursor(encoded)).toEqual({ t: '2026-12-01T10:00:00.000Z', id: 4 });
    expect(() => readTimeCursor(encodeCursor({ t: 'nope', id: 1 }))).toThrow(expect.objectContaining({
      status: 400,
    }));
    expect(readTimeCursor(undefined)).toBeNull();
  });

  it('accepts page limits from 1 to 50', () => {
    expect(pageLimit(undefined)).toBe(20);
    expect(pageLimit('20')).toBe(20);
    expect(pageLimit(1)).toBe(1);
    expect(pageLimit(50)).toBe(50);
    expect(() => pageLimit(0)).toThrow(expect.objectContaining({ status: 400 }));
    expect(() => pageLimit(51)).toThrow(expect.objectContaining({ status: 400 }));
  });

  it('formats timestamps and request metadata', () => {
    expect(iso(null)).toBeNull();
    expect(iso('2026-12-01T10:00:00.000Z')).toBe('2026-12-01T10:00:00.000Z');
    expect(iso('not-a-date')).toBeNull();
    const meta = requestMeta({
      ip: '127.0.0.1',
      get: () => 'vitest',
      user: { id: 3, role: 'STUDENT' },
    });
    expect(meta).toEqual({
      ip: '127.0.0.1',
      userAgent: 'vitest',
      actorId: 3,
      actorRole: 'STUDENT',
    });
  });

  it('sends the shared error object', () => {
    const res = {
      locals: {},
      statusCode: 0,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
    sendError(res, 403, 'FORBIDDEN', 'Чужая заявка');
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ code: 'FORBIDDEN', message: 'Чужая заявка', details: [] });
  });
});
