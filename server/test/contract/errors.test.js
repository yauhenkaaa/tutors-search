import client from 'prom-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertSchema, documentedErrorStatuses } from './shape.js';

let ctx;

beforeAll(async () => {
  const { createApp } = await import('../../src/app.js');
  ctx = await createApp();
});

afterAll(async () => {
  if (ctx) {
    const { shutdown } = await import('../../src/app.js');
    await shutdown(ctx);
  }
  client.register.clear();
});

describe('error contract', () => {
  it('returns the OpenAPI error object for an invalid registration', async () => {
    const res = await request(ctx.app).post('/api/v1/auth/register').send({});
    expect(documentedErrorStatuses).toContain(res.status);
    expect(res.status).toBe(400);
    assertSchema('Error', res.body);
    expect(res.body.details.length).toBeGreaterThan(0);
    expect(res.body.details.every((item) => typeof item.message === 'string' && item.message.length > 0)).toBe(true);
  });

  it('rejects registration as ADMIN at the contract boundary', async () => {
    const res = await request(ctx.app).post('/api/v1/auth/register').send({
      email: 'admin-attempt@example.com',
      password: 'correct-horse',
      full_name: 'Иван Петров',
      role: 'ADMIN',
    });
    expect(res.status).toBe(400);
    assertSchema('Error', res.body);
  });

  it('rejects role on a tutor profile body', async () => {
    const res = await request(ctx.app).put('/api/v1/tutor/profile').send({
      full_name: 'Репетитор Анна',
      phone: '+375291234567',
      bio: 'Готовлю к экзамену по математике.',
      price_per_hour: 40,
      experience_years: 6,
      city_id: 1,
      subject_ids: [1],
      formats: ['online'],
      metro_station_ids: [],
      category_ids: [1],
      photo_url: null,
      role: 'OWNER',
    });
    expect(res.status).toBe(400);
    assertSchema('Error', res.body);
  });
});
