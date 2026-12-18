let io = null;

export function setIo(instance) {
  io = instance;
}

export function emitChat(chatId, event, payload) {
  if (!io) return;
  io.to(`chat:${chatId}`).emit(event, payload);
}
