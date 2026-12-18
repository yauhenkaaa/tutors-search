const LESSON_FORMATS = ['online', 'at_tutor', 'at_student'];

function uniqueNumbers(values) {
  return [...new Set((values || []).map((item) => Number(item)).filter((item) => Number.isInteger(item) && item > 0))];
}

export function buildTutorProfilePayload(values) {
  const source = values || {};
  return {
    full_name: String(source.full_name ?? '').trim(),
    phone: source.phone ? String(source.phone).trim() : null,
    bio: String(source.bio ?? '').trim(),
    price_per_hour: Number(source.price_per_hour),
    experience_years: Number(source.experience_years),
    city_id: Number(source.city_id),
    subject_ids: uniqueNumbers(source.subject_ids),
    formats: [...new Set(source.formats || [])].filter((item) => LESSON_FORMATS.includes(item)),
    metro_station_ids: uniqueNumbers(source.metro_station_ids),
    category_ids: uniqueNumbers(source.category_ids),
    photo_url: source.photo_url ? String(source.photo_url).trim() : null,
  };
}

export function tutorFormState(initial) {
  const source = initial || {};
  return {
    full_name: source.full_name ?? '',
    phone: source.phone ?? '',
    bio: source.bio ?? '',
    price_per_hour: source.price_per_hour ?? '',
    experience_years: source.experience_years ?? '',
    city_id: source.city_id ?? '',
    subject_ids: source.subject_ids ? [...source.subject_ids] : [],
    formats: source.formats ? [...source.formats] : [],
    metro_station_ids: source.metro_station_ids ? [...source.metro_station_ids] : [],
    category_ids: source.category_ids ? [...source.category_ids] : [],
    photo_url: source.photo_url ?? '',
  };
}
