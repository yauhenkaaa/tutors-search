import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { writeAudit } from '../audit.js';
import { withTransaction } from '../db.js';
import { HttpError, translateDbError } from '../errors.js';
import { mapDocument, mapSlot } from '../presenters.js';
import * as tutors from '../repositories/tutors.js';
import * as users from '../repositories/users.js';
import { deleteObject, putObject } from '../storage/s3.js';
import { buildMe } from './authService.js';

const MIME = new Set(['application/pdf', 'image/jpeg', 'image/png']);

function pairKey(pairs) {
  return pairs
    .map((pair) => `${pair.subject_id ?? pair[0]}:${pair.prep_category_id ?? pair[1]}`)
    .sort()
    .join('|');
}

function sniff(buffer) {
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('utf8') === '%PDF') return 'application/pdf';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  return null;
}

function cleanName(value) {
  const fullName = String(value ?? '').trim();
  if (fullName.length < 2 || fullName.length > 200) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Имя должно содержать от 2 до 200 символов');
  }
  return fullName;
}

export async function saveProfile(userId, body, meta) {
  const fullName = cleanName(body.full_name);
  if (!body.category_ids?.length) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Укажите хотя бы одну категорию подготовки');
  }
  const price = Math.round(Number(body.price_per_hour) * 100) / 100;
  const pairs = [];
  for (const subjectId of body.subject_ids) {
    for (const categoryId of body.category_ids) pairs.push([subjectId, categoryId]);
  }
  try {
    return await withTransaction(async (client) => {
      if (!(await tutors.cityExists(body.city_id, client))) {
        throw new HttpError(422, 'UNKNOWN_REFERENCE', 'Неизвестный город');
      }
      if (!(await tutors.idsExist('subjects', body.subject_ids, client))) {
        throw new HttpError(422, 'UNKNOWN_REFERENCE', 'Неизвестный предмет');
      }
      if (!(await tutors.idsExist('prep_categories', body.category_ids, client))) {
        throw new HttpError(422, 'UNKNOWN_REFERENCE', 'Неизвестная категория подготовки');
      }
      if (!(await tutors.metroInCity(body.metro_station_ids, body.city_id, client))) {
        throw new HttpError(422, 'DOMAIN_RULE', 'Станция метро должна находиться в городе анкеты');
      }
      const before = await users.loadUserCore(userId, client);
      const nameChanged = before.full_name !== fullName;
      const existing = await tutors.findTutorRow(userId, client);
      const previous = existing ? await tutors.listSubjectPairs(userId, client) : [];
      const subjectsChanged = pairKey(previous) !== pairKey(pairs);
      await users.updateUserFields(userId, { fullName, phone: body.phone ?? null }, client);
      const payload = {
        userId,
        bio: body.bio,
        price,
        experienceYears: body.experience_years,
        cityId: body.city_id,
        photoUrl: body.photo_url ?? null,
      };
      if (!existing) {
        await tutors.insertTutor(payload, client);
      } else {
        await tutors.clearMetro(userId, client);
        await tutors.updateTutorCore(payload, client);
      }
      await tutors.replaceTutorRelations(userId, {
        pairs,
        formats: body.formats,
        metroIds: body.metro_station_ids,
        subjectsChanged: !existing || subjectsChanged,
      }, client);
      const becameModeration = !existing
        || existing.status === 'DRAFT'
        || ((nameChanged || subjectsChanged) && (existing.status === 'APPROVED' || existing.status === 'REJECTED'));
      if (becameModeration) {
        await writeAudit({
          actorId: userId,
          actorRole: 'TUTOR',
          action: 'TUTOR_STATUS_CHANGED',
          entityType: 'tutor',
          entityId: userId,
          success: true,
          ip: meta.ip,
          userAgent: meta.userAgent,
          details: {
            from: existing?.status ?? null,
            to: 'ON_MODERATION',
            name_changed: nameChanged,
            subjects_changed: subjectsChanged || !existing,
          },
        }, client);
      }
      return buildMe(userId, client);
    });
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function createSlot(userId, startTime, meta) {
  const start = new Date(startTime);
  if (Number.isNaN(start.getTime()) || start.getTime() <= Date.now()) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Начало слота должно быть в будущем');
  }
  try {
    const row = await withTransaction(async (client) => {
      const tutor = await tutors.findTutorRow(userId, client);
      if (!tutor) throw new HttpError(409, 'PROFILE_REQUIRED', 'Сначала сохраните анкету');
      return tutors.insertSlot(userId, start.toISOString(), client);
    });
    return mapSlot(row);
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function removeSlot(userId, slot, meta) {
  if (slot.status !== 'free') {
    throw new HttpError(409, 'SLOT_NOT_FREE', 'Удалить можно только свободный слот');
  }
  try {
    await withTransaction(async (client) => {
      await tutors.deleteSlot(slot.id, client);
    });
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function uploadDocument(userId, file, meta) {
  if (!file || !file.buffer) {
    throw new HttpError(422, 'UNSUPPORTED_FILE', 'Нужен один файл PDF, JPEG или PNG');
  }
  let mime = file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype;
  const sniffed = sniff(file.buffer);
  if (!MIME.has(mime) || sniffed !== mime) {
    throw new HttpError(422, 'UNSUPPORTED_FILE', 'Допустимы только PDF, JPEG и PNG');
  }
  if (!file.size || file.size > 10 * 1024 * 1024) {
    throw new HttpError(422, 'FILE_TOO_LARGE', 'Файл больше 10 МБ');
  }
  const tutor = await tutors.findTutorRow(userId);
  if (!tutor) throw new HttpError(409, 'PROFILE_REQUIRED', 'Сначала сохраните анкету');
  const originalName = path.basename(String(file.originalname || 'document')).trim().slice(0, 255) || 'document';
  const objectKey = `tutors/${userId}/${randomUUID()}`;
  await putObject({ key: objectKey, body: file.buffer, contentType: mime });
  try {
    const row = await withTransaction((client) => tutors.insertDocument({
      tutorId: userId,
      objectKey,
      originalName,
      mimeType: mime,
      sizeBytes: file.size,
    }, client));
    return mapDocument(row);
  } catch (err) {
    try {
      await deleteObject(objectKey);
    } catch {
      /* the original storage error is already a 503; keep the database error */
    }
    throw translateDbError(err);
  }
}

export async function removeDocument(userId, document) {
  await deleteObject(document.object_key);
  try {
    await tutors.deleteDocument(document.id);
  } catch (err) {
    throw translateDbError(err);
  }
}
