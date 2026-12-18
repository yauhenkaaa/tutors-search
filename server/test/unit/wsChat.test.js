import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/auth/tokens.js', () => ({
  readAccessToken: vi.fn(),
  isJtiRevoked: vi.fn(),
  isUserRevoked: vi.fn(),
}));

vi.mock('../../src/repositories/users.js', () => ({
  findAuthUser: vi.fn(),
}));

vi.mock('../../src/repositories/chats.js', () => ({
  findChat: vi.fn(),
}));

import { isJtiRevoked, isUserRevoked, readAccessToken } from '../../src/auth/tokens.js';
import { findChat } from '../../src/repositories/chats.js';
import { findAuthUser } from '../../src/repositories/users.js';
import { emitChat, setIo } from '../../src/ws/hub.js';
import { attachChat } from '../../src/ws/chat.js';

function install() {
  let auth;
  let connection;
  const io = {
    use(fn) { auth = fn; },
    on(event, fn) {
      if (event === 'connection') connection = fn;
    },
  };
  attachChat(io);
  return { auth, connection };
}

describe('chat socket', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setIo(null);
  });

  it('rejects a socket that has no token', async () => {
    const { auth } = install();
    const next = vi.fn();
    await auth({ handshake: { headers: {}, auth: {} } }, next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(Error);
  });

  it('rejects a revoked token', async () => {
    readAccessToken.mockReturnValue({ sub: '2', jti: 'j' });
    isJtiRevoked.mockResolvedValue(true);
    isUserRevoked.mockResolvedValue(false);
    const { auth } = install();
    const next = vi.fn();
    await auth({ handshake: { headers: { authorization: 'Bearer token' }, auth: {} } }, next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(Error);
  });

  it('joins the participant room and refuses a foreign chat', async () => {
    readAccessToken.mockReturnValue({ sub: '2', jti: 'j' });
    isJtiRevoked.mockResolvedValue(false);
    isUserRevoked.mockResolvedValue(false);
    findAuthUser.mockResolvedValue({ id: 2, status: 'ACTIVE' });
    const { auth, connection } = install();
    const socket = {
      handshake: { headers: { authorization: 'Bearer token' }, auth: {} },
      handlers: {},
      join: vi.fn(),
      on(event, fn) { this.handlers[event] = fn; },
    };
    const next = vi.fn();
    await auth(socket, next);
    expect(next).toHaveBeenCalledWith();
    expect(socket.user.id).toBe(2);

    connection(socket);
    findChat.mockResolvedValueOnce({ id: 4, student_id: 2, tutor_id: 3 });
    const allowed = vi.fn();
    await socket.handlers['chat:join'](4, allowed);
    expect(socket.join).toHaveBeenCalledWith('chat:4');
    expect(allowed).toHaveBeenCalledWith({ ok: true });

    findChat.mockResolvedValueOnce({ id: 5, student_id: 8, tutor_id: 9 });
    const denied = vi.fn();
    await socket.handlers['chat:join'](5, denied);
    expect(denied).toHaveBeenCalledWith({ ok: false });
  });

  it('emits only after the server is attached', () => {
    emitChat(4, 'chat:message', { id: 1 });
    const emit = vi.fn();
    const to = vi.fn(() => ({ emit }));
    setIo({ to });
    emitChat(4, 'chat:message', { id: 1 });
    expect(to).toHaveBeenCalledWith('chat:4');
    expect(emit).toHaveBeenCalledWith('chat:message', { id: 1 });
  });
});
