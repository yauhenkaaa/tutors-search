import { readAccessToken, isJtiRevoked, isUserRevoked } from '../auth/tokens.js';
import { findAuthUser } from '../repositories/users.js';
import { findChat } from '../repositories/chats.js';
import { setIo } from './hub.js';

export function attachChat(io) {
  setIo(io);
  io.use(async (socket, next) => {
    try {
      const header = socket.handshake.headers?.authorization;
      const raw = socket.handshake.auth?.token
        || (typeof header === 'string' ? header.replace(/^Bearer\s+/i, '') : '');
      if (!raw) {
        next(new Error('unauthorized'));
        return;
      }
      const payload = readAccessToken(raw);
      if (await isJtiRevoked(payload.jti) || await isUserRevoked(payload.sub)) {
        next(new Error('unauthorized'));
        return;
      }
      const user = await findAuthUser(Number(payload.sub));
      if (!user || user.status !== 'ACTIVE') {
        next(new Error('unauthorized'));
        return;
      }
      socket.user = user;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('chat:join', async (chatId, ack) => {
      try {
        const chat = await findChat(Number(chatId));
        const allowed = chat && (
          Number(chat.student_id) === Number(socket.user.id)
          || Number(chat.tutor_id) === Number(socket.user.id)
        );
        if (!allowed) {
          if (typeof ack === 'function') ack({ ok: false });
          return;
        }
        await socket.join(`chat:${chat.id}`);
        if (typeof ack === 'function') ack({ ok: true });
      } catch {
        if (typeof ack === 'function') ack({ ok: false });
      }
    });
  });
}
