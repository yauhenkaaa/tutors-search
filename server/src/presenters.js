import { iso } from './http.js';
import { objectUrl } from './storage/s3.js';

function asJson(value, fallback) {
  if (value == null) return fallback;
  if (typeof value === 'string') return JSON.parse(value);
  return value;
}

export function mapDocument(row) {
  return {
    id: Number(row.id),
    original_filename: row.original_name ?? row.original_filename,
    mime_type: row.mime_type,
    size_bytes: Number(row.size_bytes),
    status: row.status,
    rejection_reason: row.rejection_reason ?? null,
    download_url: objectUrl(row.object_key),
    created_at: iso(row.created_at),
  };
}

export function mapTutorSelf(row) {
  if (!row) return null;
  const documents = asJson(row.documents, []).map(mapDocument);
  return {
    bio: row.bio,
    price_per_hour: Number(row.price_per_hour),
    experience_years: Number(row.experience_years),
    city_id: Number(row.city_id),
    city: asJson(row.city, null),
    subject_ids: asJson(row.subject_ids, []).map(Number),
    subjects: asJson(row.subjects, []),
    formats: asJson(row.formats, []),
    metro_station_ids: asJson(row.metro_station_ids, []).map(Number),
    metro_stations: asJson(row.metro_stations, []),
    category_ids: asJson(row.category_ids, []).map(Number),
    categories: asJson(row.categories, []),
    photo_url: row.photo_url ?? null,
    status: row.status,
    rejection_reason: row.rejection_reason ?? null,
    is_active: row.is_active,
    documents_verified: row.documents_verified,
    rating_avg: row.rating_avg == null ? null : Number(row.rating_avg),
    reviews_count: Number(row.reviews_count ?? 0),
    documents,
  };
}

export function mapAccount(row, studentProfile, tutorProfile) {
  return {
    id: Number(row.id),
    email: row.email,
    role: row.role,
    status: row.status,
    full_name: row.full_name,
    phone: row.phone ?? null,
    avatar_url: row.avatar_url ?? null,
    created_at: iso(row.created_at),
    student_profile: studentProfile,
    tutor_profile: tutorProfile,
  };
}

export function mapSearchItem(row) {
  return {
    id: Number(row.id),
    full_name: row.full_name,
    photo_url: row.photo_url ?? null,
    price_per_hour: Number(row.price_per_hour),
    experience_years: Number(row.experience_years),
    rating_avg: row.rating_avg == null ? null : Number(row.rating_avg),
    reviews_count: Number(row.reviews_count ?? 0),
    city: asJson(row.city, null),
    subjects: asJson(row.subjects, []),
    formats: asJson(row.formats, []),
    documents_verified: row.documents_verified,
  };
}

export function mapPublicTutor(row, reviews) {
  return {
    id: Number(row.id),
    full_name: row.full_name,
    photo_url: row.photo_url ?? null,
    bio: row.bio,
    price_per_hour: Number(row.price_per_hour),
    experience_years: Number(row.experience_years),
    city: asJson(row.city, null),
    metro_stations: asJson(row.metro_stations, []),
    subjects: asJson(row.subjects, []),
    categories: asJson(row.categories, []),
    formats: asJson(row.formats, []),
    documents_verified: row.documents_verified,
    rating_avg: row.rating_avg == null ? null : Number(row.rating_avg),
    reviews_count: Number(row.reviews_count ?? 0),
    reviews,
  };
}

export function mapAdminTutor(row) {
  const self = mapTutorSelf(row);
  return {
    id: Number(row.id),
    email: row.email,
    phone: row.phone ?? null,
    full_name: row.full_name,
    status: row.status,
    rejection_reason: row.rejection_reason ?? null,
    is_active: row.is_active,
    documents_verified: row.documents_verified,
    bio: self.bio,
    price_per_hour: self.price_per_hour,
    experience_years: self.experience_years,
    city: self.city,
    subjects: self.subjects,
    formats: self.formats,
    metro_stations: self.metro_stations,
    categories: self.categories,
    photo_url: self.photo_url,
    rating_avg: self.rating_avg,
    reviews_count: self.reviews_count,
    documents: self.documents,
    created_at: iso(row.created_at),
  };
}

export function mapReview(row) {
  const reply = row.reply_body
    ? {
      id: Number(row.id),
      review_id: Number(row.id),
      author_id: Number(row.reply_tutor_id),
      text: row.reply_body,
      created_at: iso(row.reply_created_at),
    }
    : null;
  return {
    id: Number(row.id),
    tutor_id: Number(row.tutor_id),
    author_id: Number(row.author_id),
    author_name: row.author_name,
    rating: Number(row.rating),
    text: row.body,
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
    reply,
  };
}

export function mapAdminReview(row) {
  return {
    ...mapReview(row),
    is_deleted: row.is_deleted,
    deleted_at: row.is_deleted ? iso(row.updated_at) : null,
  };
}

export function mapSlot(row) {
  return {
    id: Number(row.id),
    tutor_id: Number(row.tutor_id),
    start_time: iso(row.start_time),
    end_time: iso(row.end_time),
    status: row.status,
  };
}

export function mapBooking(row) {
  return {
    id: Number(row.id),
    student_id: Number(row.student_id),
    tutor_id: Number(row.tutor_id),
    student_name: row.student_name,
    tutor_name: row.tutor_name,
    slot_id: Number(row.slot_id),
    subject_id: Number(row.subject_id),
    subject_name: row.subject_name,
    status: row.status,
    rejection_reason: row.rejection_reason ?? null,
    reference_price_per_hour: Number(row.reference_price_per_hour),
    cancel_before_hours: Number(row.cancel_before_hours),
    start_time: iso(row.start_time),
    end_time: iso(row.end_time),
    chat_id: Number(row.chat_id),
    created_at: iso(row.created_at),
  };
}

export function mapChat(row) {
  return {
    id: Number(row.id),
    booking_id: Number(row.booking_id),
    booking_status: row.booking_status,
    peer_id: Number(row.peer_id),
    peer_name: row.peer_name,
    peer_role: row.peer_role,
    last_message_text: row.last_message_text ?? null,
    last_message_at: row.last_message_at ? iso(row.last_message_at) : null,
  };
}

export function mapMessage(row) {
  return {
    id: Number(row.id),
    chat_id: Number(row.chat_id),
    sender_id: Number(row.sender_id),
    text: row.body,
    created_at: iso(row.created_at),
  };
}

export function mapAudit(row) {
  const details = row.details && typeof row.details === 'object' ? row.details : {};
  const entityRaw = row.entity_id == null ? null : String(row.entity_id);
  const entityId = entityRaw && /^\d+$/.test(entityRaw) ? Number(entityRaw) : null;
  const roles = new Set(['STUDENT', 'TUTOR', 'ADMIN', 'OWNER']);
  return {
    id: Number(row.id),
    created_at: iso(row.occurred_at),
    actor_id: row.actor_id == null ? null : Number(row.actor_id),
    actor_role: roles.has(row.actor_role) ? row.actor_role : null,
    action: row.action,
    entity_type: row.entity_type ?? null,
    entity_id: entityId,
    ip: row.ip == null ? null : String(row.ip).slice(0, 45),
    user_agent: row.user_agent ?? null,
    success: details.success === true,
  };
}

export function mapAdminAccount(row) {
  return {
    id: Number(row.id),
    email: row.email,
    role: 'ADMIN',
    status: row.status,
    full_name: row.full_name,
    phone: row.phone ?? null,
    created_at: iso(row.created_at),
  };
}

export function mapUserModeration(row, blockedUntil) {
  return {
    id: Number(row.id),
    email: row.email,
    role: row.role,
    status: row.status,
    full_name: row.full_name,
    blocked_until: blockedUntil ? iso(blockedUntil) : null,
  };
}
