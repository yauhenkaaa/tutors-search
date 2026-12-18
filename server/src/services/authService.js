import { randomUUID } from 'node:crypto';
import { writeAudit } from '../audit.js';
import { hashPassword, verifyPassword } from '../auth/passwords.js';
import { issueSession, isJtiRevoked, revokeJti } from '../auth/tokens.js';
import { ACCESS_TTL_SEC, REFRESH_TTL_SEC } from '../constants.js';
import { withTransaction } from '../db.js';
import { HttpError, translateDbError } from '../errors.js';
import { mapAccount, mapTutorSelf } from '../presenters.js';
import * as tutors from '../repositories/tutors.js';
import * as users from '../repositories/users.js';
import { deleteObject, ensureAvatarReadable, objectUrl, putObject } from '../storage/s3.js';

function cleanName(value) {
  const fullName = String(value ?? '').trim();
  if (fullName.length < 2 || fullName.length > 200) {
    throw new HttpError(422, 'DOMAIN_RULE', 'Имя должно содержать от 2 до 200 символов');
  }
  return fullName;
}

function cleanEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export async function buildMe(userId, client) {
  const user = await users.loadUserCore(userId, client);
  if (!user) return null;
  let studentProfile = null;
  let tutorProfile = null;
  if (user.role === 'STUDENT') {
    studentProfile = await users.loadStudentProfile(userId, client);
  } else if (user.role === 'TUTOR') {
    const graph = await tutors.findTutorGraph(userId, client);
    tutorProfile = graph ? mapTutorSelf(graph) : null;
  }
  return mapAccount(user, studentProfile, tutorProfile);
}

async function issueBody(user) {
  const session = await issueSession(user);
  const me = await buildMe(user.id);
  return {
    refreshToken: session.refreshToken,
    body: {
      access_token: session.accessToken,
      token_type: 'Bearer',
      expires_in: session.expiresIn,
      user: me,
    },
  };
}

async function openSession(user, meta, action, details) {
  await writeAudit({
    actorId: user.id,
    actorRole: user.role,
    action,
    entityType: 'user',
    entityId: user.id,
    success: true,
    ip: meta.ip,
    userAgent: meta.userAgent,
    details,
  });
  return issueBody(user);
}

export async function register(body, meta) {
  const email = cleanEmail(body.email);
  const fullName = cleanName(body.full_name);
  const role = body.role;
  if (role !== 'STUDENT' && role !== 'TUTOR') {
    throw new HttpError(422, 'DOMAIN_RULE', 'Регистрация доступна только для ученика и преподавателя');
  }
  try {
    const user = await withTransaction(async (client) => {
      const created = await users.insertUser({
        email,
        passwordHash: await hashPassword(body.password),
        role,
        fullName,
        phone: body.phone ?? null,
      }, client);
      if (role === 'STUDENT') await users.insertStudentProfile(created.id, client);
      return created;
    });
    return openSession(user, meta, 'USER_REGISTERED', { email, role });
  } catch (err) {
    throw translateDbError(err);
  }
}

export async function login(body, meta) {
  const email = cleanEmail(body.email);
  const user = await users.findByEmail(email);
  const matches = user ? await verifyPassword(user.password_hash, body.password) : false;
  if (!user || !matches) {
    await writeAudit({
      actorId: user?.id ?? null,
      actorRole: user?.role ?? null,
      action: 'LOGIN_FAILURE',
      entityType: 'user',
      entityId: user?.id ?? null,
      success: false,
      ip: meta.ip,
      userAgent: meta.userAgent,
      details: { email },
    });
    throw new HttpError(401, 'UNAUTHORIZED', 'Неверный email или пароль');
  }
  if (user.status === 'BLOCKED') {
    await writeAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'LOGIN_FAILURE',
      entityType: 'user',
      entityId: user.id,
      success: false,
      ip: meta.ip,
      userAgent: meta.userAgent,
      details: { email, reason: 'blocked' },
    });
    throw new HttpError(403, 'USER_BLOCKED', 'Учётная запись заблокирована');
  }
  return openSession(user, meta, 'LOGIN_SUCCESS', { email });
}

export async function refresh(user, refreshPayload) {
  if (user.status === 'BLOCKED') {
    throw new HttpError(403, 'USER_BLOCKED', 'Учётная запись заблокирована');
  }
  if (await isJtiRevoked(refreshPayload.jti)) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Сессия недействительна');
  }
  await revokeJti(refreshPayload.jti, REFRESH_TTL_SEC);
  return issueBody(user);
}

export async function updateStudent(userId, body) {
  const fields = {};
  if (body.full_name != null) fields.fullName = cleanName(body.full_name);
  if ('phone' in body) fields.phone = body.phone;
  const profile = {};
  if ('goals' in body) profile.goals = body.goals;
  if ('study_level' in body) profile.studyLevel = body.study_level;
  await withTransaction(async (client) => {
    await users.updateUserFields(userId, fields, client);
    await users.updateStudentProfile(userId, profile, client);
  });
  return buildMe(userId);
}

function imageType(buffer, declared) {
  const mime = declared === 'image/jpg' ? 'image/jpeg' : declared;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return mime === 'image/jpeg' ? 'image/jpeg' : null;
  }
  if (buffer.length >= 8
    && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return mime === 'image/png' ? 'image/png' : null;
  }
  return null;
}

export async function uploadAvatar(userId, file) {
  if (!file?.buffer) {
    throw new HttpError(422, 'UNSUPPORTED_FILE', 'Нужен один файл JPEG или PNG');
  }
  const mime = imageType(file.buffer, file.mimetype);
  if (!mime) {
    throw new HttpError(422, 'UNSUPPORTED_FILE', 'Допустимы только JPEG и PNG');
  }
  if (!file.size || file.size > 5 * 1024 * 1024) {
    throw new HttpError(422, 'FILE_TOO_LARGE', 'Файл больше 5 МБ');
  }
  const objectKey = `avatars/${userId}/${randomUUID()}`;
  await ensureAvatarReadable();
  await putObject({ key: objectKey, body: file.buffer, contentType: mime });
  const url = objectUrl(objectKey);
  await withTransaction(async (client) => {
    await users.setAvatarUrl(userId, url, client);
    const tutor = await tutors.findTutorRow(userId, client);
    if (tutor) await tutors.setPhotoUrl(userId, url, client);
  });
  return buildMe(userId);
}

function avatarObjectKey(url) {
  if (!url) return null;
  const marker = '/avatars/';
  const index = String(url).indexOf(marker);
  if (index < 0) return null;
  return decodeURIComponent(String(url).slice(index + 1));
}

export async function deleteAccount(user, refreshPayload, accessJti, meta) {
  let avatarUrl = null;
  try {
    avatarUrl = await withTransaction(async (client) => {
      const stored = await users.removeAccount(user.id, client);
      await writeAudit({
        actorId: null,
        actorRole: user.role,
        action: 'ACCOUNT_DELETED',
        entityType: 'user',
        entityId: user.id,
        success: true,
        ip: meta?.ip,
        userAgent: meta?.userAgent,
        details: { email: user.email },
      }, client);
      return stored;
    });
  } catch (err) {
    throw translateDbError(err);
  }
  await revokeJti(refreshPayload?.jti, REFRESH_TTL_SEC);
  if (accessJti) await revokeJti(accessJti, ACCESS_TTL_SEC);
  const key = avatarObjectKey(avatarUrl);
  if (key) {
    try {
      await deleteObject(key);
    } catch {
      /* учётная запись уже удалена */
    }
  }
}

export async function logout(user, refreshPayload, accessJti) {
  await revokeJti(refreshPayload.jti, REFRESH_TTL_SEC);
  if (accessJti) await revokeJti(accessJti, ACCESS_TTL_SEC);
  return user;
}
