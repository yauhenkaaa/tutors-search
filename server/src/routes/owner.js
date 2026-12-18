import { Router } from 'express';
import { asyncHandler, requestMeta } from '../http.js';
import * as owner from '../services/ownerService.js';

const router = Router();

router.post('/owner/admins', asyncHandler(async (req, res) => {
  const account = await owner.createAdmin(req.user, req.body, requestMeta(req));
  res.status(201).json(account);
}));

router.patch('/owner/admins/:id', asyncHandler(async (req, res) => {
  res.json(await owner.updateAdmin(req.user, Number(req.params.id), req.body, requestMeta(req)));
}));

router.delete('/owner/admins/:id', asyncHandler(async (req, res) => {
  await owner.revokeAdmin(req.user, Number(req.params.id), requestMeta(req));
  res.status(204).end();
}));

router.get('/owner/settings', asyncHandler(async (_req, res) => {
  res.json(await owner.getSettings());
}));

router.put('/owner/settings', asyncHandler(async (req, res) => {
  res.json(await owner.updateSettings(req.user, req.body.cancel_before_hours, requestMeta(req)));
}));

router.get('/owner/analytics', asyncHandler(async (req, res) => {
  res.json(await owner.analytics(req.query));
}));

router.get('/owner/audit-log', asyncHandler(async (req, res) => {
  res.json(await owner.auditLog(req.query));
}));

export default router;
