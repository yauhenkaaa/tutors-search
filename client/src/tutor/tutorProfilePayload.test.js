import { describe, expect, it } from 'vitest';
import { buildTutorProfilePayload } from './tutorProfilePayload.js';

describe('buildTutorProfilePayload', () => {
  it('omits role and status and keeps the profile whitelist', () => {
    const payload = buildTutorProfilePayload({
      full_name: '  Анна Смирнова  ',
      phone: ' +375291112233 ',
      bio: ' Готовлю к экзамену ',
      price_per_hour: '30',
      experience_years: '4',
      city_id: '1',
      subject_ids: [1, 1, '2', 0],
      formats: ['online', 'online', 'offline', 'at_tutor'],
      metro_station_ids: [],
      category_ids: [2, '2'],
      photo_url: '',
      role: 'ADMIN',
      status: 'APPROVED',
      rating: 5,
      rating_avg: 4.8,
      is_active: false,
    });

    expect(Object.keys(payload).sort()).toEqual([
      'bio',
      'category_ids',
      'city_id',
      'experience_years',
      'formats',
      'full_name',
      'metro_station_ids',
      'phone',
      'photo_url',
      'price_per_hour',
      'subject_ids',
    ]);
    expect(payload).not.toHaveProperty('role');
    expect(payload).not.toHaveProperty('status');
    expect(payload).not.toHaveProperty('rating');
    expect(payload).not.toHaveProperty('rating_avg');
    expect(payload.full_name).toBe('Анна Смирнова');
    expect(payload.phone).toBe('+375291112233');
    expect(payload.bio).toBe('Готовлю к экзамену');
    expect(payload.subject_ids).toEqual([1, 2]);
    expect(payload.formats).toEqual(['online', 'at_tutor']);
    expect(payload.category_ids).toEqual([2]);
    expect(payload.photo_url).toBeNull();
  });

  it('turns a missing phone into null', () => {
    const payload = buildTutorProfilePayload({ full_name: 'Анна' });
    expect(payload.phone).toBeNull();
    expect(payload.photo_url).toBeNull();
    expect(payload).not.toHaveProperty('role');
    expect(payload).not.toHaveProperty('status');
  });
});
