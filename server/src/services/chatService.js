import { writeAudit } from '../audit.js';
import { withTransaction } from '../db.js';
import { HttpError, translateDbError } from '../errors.js';
import { encodeCursor, iso, pageLimit, readTimeCursor } from '../http.js';
import { mapChat, mapMessage } from '../presenters.js';
import * as chats from '../repositories/chats.js';
import { emitChat } from '../ws/hub.js';

export async function list(userId, query) {
  const limit = pageLimit(query.limit);
  const rows = await chats.listChats(userId, {
    cursor: readTimeCursor(query.cursor),
    limit,
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(mapChat),
    next_cursor: hasMore ? encodeCursor({ t: iso(last.activity_at), id: Number(last.id) }) : null,
  };
}

export async function history(chat, query) {
  const limit = pageLimit(query.limit);
  const rows = await chats.listMessages(chat.id, {
    cursor: readTimeCursor(query.cursor),
    limit,
  });
  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const oldest = slice[slice.length - 1];
  return {
    items: slice.slice().reverse().map(mapMessage),
    next_cursor: hasMore ? encodeCursor({ t: iso(oldest.created_at), id: Number(oldest.id) }) : null,
  };
}

export async function send(user, chat, text, meta) {
  if (chat.booking_status === 'REJECTED' || chat.booking_status === 'CANCELLED') {
    throw new HttpError(409, 'CHAT_CLOSED', 'Чат закрыт для этой заявки');
  }
  try {
    const row = await withTransaction(async (client) => {
      const message = await chats.insertMessage({
        chatId: chat.id,
        senderId: user.id,
        text,
      }, client);
      await writeAudit({
        actorId: user.id,
        actorRole: user.role,
        action: 'CHAT_MESSAGE',
        entityType: 'chat',
        entityId: chat.id,
        success: true,
        ip: meta.ip,
        userAgent: meta.userAgent,
        details: { message_id: message.id },
      }, client);
      return message;
    });
    const payload = mapMessage(row);
    emitChat(chat.id, 'chat:message', payload);
    return payload;
  } catch (err) {
    throw translateDbError(err);
  }
}
