import { Router } from 'express';
import { asyncHandler, clearRefreshCookie, requestMeta, setRefreshCookie } from '../http.js';
import { limitLogin } from '../middleware/rateLimit.js';
import * as auth from '../services/authService.js';

const router = Router();

router.post('/auth/register', asyncHandler(async (req, res) => {
  const result = await auth.register(req.body, requestMeta(req));
  setRefreshCookie(res, result.refreshToken);
  res.status(201).json(result.body);
}));

router.post('/auth/login', limitLogin, asyncHandler(async (req, res) => {
  const result = await auth.login(req.body, requestMeta(req));
  setRefreshCookie(res, result.refreshToken);
  res.status(200).json(result.body);
}));

router.post('/auth/refresh', asyncHandler(async (req, res) => {
  try {
    const result = await auth.refresh(req.user, req.refreshPayload, requestMeta(req));
    setRefreshCookie(res, result.refreshToken);
    res.status(200).json(result.body);
  } catch (err) {
    if (err.status === 403) clearRefreshCookie(res);
    throw err;
  }
}));

router.post('/auth/logout', asyncHandler(async (req, res) => {
  await auth.logout(req.user, req.refreshPayload, req.accessJti ?? null);
  clearRefreshCookie(res);
  res.status(204).end();
}));

router.get('/auth/me', asyncHandler(async (req, res) => {
  res.json(await auth.buildMe(req.user.id));
}));

router.delete('/auth/me', asyncHandler(async (req, res) => {
  await auth.deleteAccount(req.user, req.refreshPayload, req.accessJti ?? null, requestMeta(req));
  clearRefreshCookie(res);
  res.status(204).end();
}));

router.post('/auth/avatar', asyncHandler(async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  const file = files.find((item) => item.fieldname === 'file') || files[0];
  res.json(await auth.uploadAvatar(req.user.id, file));
}));

export default router;
