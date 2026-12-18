import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({
  withTransaction: vi.fn(async (fn) => fn({ tag: 'tx' })),
  query: vi.fn(),
  pool: { on: vi.fn(), end: vi.fn() },
}));

vi.mock('../../src/audit.js', () => ({ writeAudit: vi.fn() }));

vi.mock('../../src/repositories/chats.js', () => ({
  listChats: vi.fn(),
  listMessages: vi.fn(),
  insertMessage: vi.fn(),
}));

vi.mock('../../src/ws/hub.js', () => ({
  emitChat: vi.fn(),
  setIo: vi.fn(),
}));

import { emitChat } from '../../src/ws/hub.js';
import * as chats from '../../src/repositories/chats.js';
import { history, send } from '../../src/services/chatService.js';

const meta = { ip: '127.0.0.1', userAgent: 'vitest' };

describe('chat rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('refuses a message when the booking is cancelled', async () => {
    await expect(send(
      { id: 2, role: 'STUDENT' },
      { id: 4, booking_status: 'CANCELLED' },
      'Здравствуйте',
      meta,
    )).rejects.toMatchObject({ status: 409, code: 'CHAT_CLOSED' });
    expect(chats.insertMessage).not.toHaveBeenCalled();
  });

  it('stores a message and emits it to the room', async () => {
    chats.insertMessage.mockResolvedValue({
      id: 1,
      chat_id: 4,
      sender_id: 2,
      body: 'Здравствуйте',
      created_at: new Date('2026-12-01T10:00:00.000Z'),
    });
    const message = await send(
      { id: 2, role: 'STUDENT' },
      { id: 4, booking_status: 'PENDING' },
      'Здравствуйте',
      meta,
    );
    expect(message.text).toBe('Здравствуйте');
    expect(emitChat).toHaveBeenCalledWith(4, 'chat:message', expect.objectContaining({ text: 'Здравствуйте' }));
  });

  it('pages history from newest to oldest and reverses the page', async () => {
    chats.listMessages.mockResolvedValue([
      { id: 2, chat_id: 4, sender_id: 3, body: 'Второе', created_at: new Date('2026-12-01T11:00:00.000Z') },
      { id: 1, chat_id: 4, sender_id: 2, body: 'Первое', created_at: new Date('2026-12-01T10:00:00.000Z') },
    ]);
    const page = await history({ id: 4 }, { limit: 1 });
    expect(page.items.map((item) => item.text)).toEqual(['Второе']);
    expect(page.next_cursor).toEqual(expect.any(String));
  });
});
