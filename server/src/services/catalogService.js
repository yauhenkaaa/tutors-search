import { HttpError } from '../errors.js';
import { decodeCursor, encodeCursor, iso, pageLimit } from '../http.js';
import { mapPublicTutor, mapReview, mapSearchItem, mapSlot } from '../presenters.js';
import * as adminRepo from '../repositories/admin.js';
import * as reviews from '../repositories/reviews.js';
import * as tutors from '../repositories/tutors.js';

export async function search(query) {
  const sort = query.sort_by || 'rating_desc';
  const limit = pageLimit(query.limit);
  if (query.min_price != null && query.max_price != null && Number(query.min_price) > Number(query.max_price)) {
    throw new HttpError(422, 'DOMAIN_RULE', 'min_price не может быть больше max_price');
  }
  let cursor = null;
  if (query.cursor) {
    const raw = decodeCursor(query.cursor);
    const id = Number(raw?.id);
    if (!raw || raw.sort !== sort || typeof raw.v !== 'number' || !Number.isInteger(id) || id < 1) {
      throw new HttpError(400, 'INVALID_CURSOR', 'Некорректный курсор');
    }
    cursor = { v: raw.v, id };
  }
  const rows = await tutors.searchTutors({
    sort,
    limit,
    cursor,
    subjectId: query.subject_id ?? null,
    cityId: query.city_id ?? null,
    minPrice: query.min_price ?? null,
    maxPrice: query.max_price ?? null,
    minExperience: query.min_experience ?? null,
    format: query.format ?? null,
  });
  await tutors.recordSearch();
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(mapSearchItem),
    next_cursor: hasMore
      ? encodeCursor({ sort, v: tutors.searchSortValue(sort, last), id: Number(last.id) })
      : null,
  };
}

export async function getTutor(id) {
  const row = await tutors.findPublicTutor(id);
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Анкета не найдена');
  const reviewRows = await reviews.listAllPublicReviews(id);
  return mapPublicTutor(row, reviewRows.map(mapReview));
}

export async function listSlots(id, query) {
  if (!(await tutors.isPublicTutor(id))) {
    throw new HttpError(404, 'NOT_FOUND', 'Анкета не найдена');
  }
  const from = query.from ? new Date(query.from) : new Date();
  const to = query.to ? new Date(query.to) : new Date(from.getTime() + 30 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Конец окна раньше начала');
  }
  const rows = await tutors.listSlots(id, from.toISOString(), to.toISOString());
  return { items: rows.map(mapSlot) };
}

export async function listReviews(id, query) {
  if (!(await tutors.isPublicTutor(id))) {
    throw new HttpError(404, 'NOT_FOUND', 'Анкета не найдена');
  }
  const limit = pageLimit(query.limit);
  const cursor = query.cursor ? readReviewCursor(query.cursor) : null;
  const rows = await reviews.listTutorReviews(id, { cursor, limit });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(mapReview),
    next_cursor: hasMore ? encodeCursor({ t: iso(last.created_at), id: Number(last.id) }) : null,
  };
}

function readReviewCursor(value) {
  const raw = decodeCursor(value);
  const time = new Date(raw?.t);
  const id = Number(raw?.id);
  if (!raw || Number.isNaN(time.getTime()) || !Number.isInteger(id) || id < 1) {
    throw new HttpError(400, 'INVALID_CURSOR', 'Некорректный курсор');
  }
  return { t: time.toISOString(), id };
}

async function dictionary(key, loader) {
  return tutors.cachedJson(key, loader);
}

export function listSubjects() {
  return dictionary('subjects', () => adminRepo.listSubjects());
}

export function listCities() {
  return dictionary('cities', () => adminRepo.listCities());
}

export function listCategories() {
  return dictionary('categories', () => adminRepo.listCategories());
}

export function listMetro(cityId) {
  return dictionary(`metro:${cityId || 'all'}`, () => adminRepo.listMetro(cityId || null));
}

export async function contentPage(slug) {
  const page = await adminRepo.findContentPage(slug);
  if (!page) throw new HttpError(404, 'NOT_FOUND', 'Страница не найдена');
  return {
    slug: page.slug,
    title: page.title,
    body: page.body,
    updated_at: iso(page.updated_at),
  };
}
