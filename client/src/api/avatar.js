import { api } from './client.js';

const ALLOWED = new Set(['image/jpeg', 'image/png']);
const MAX_SIZE = 5 * 1024 * 1024;

export async function uploadAvatar(file) {
  const type = file?.type === 'image/jpg' ? 'image/jpeg' : file?.type;
  if (!file || !ALLOWED.has(type)) {
    throw new Error('Нужен файл JPEG или PNG');
  }
  if (file.size > MAX_SIZE) {
    throw new Error('Файл больше 5 МБ');
  }
  const body = new FormData();
  body.append('file', file);
  return api('/auth/avatar', { method: 'POST', formData: body });
}
