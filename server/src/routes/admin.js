import { Router } from 'express';
import { asyncHandler, requestMeta } from '../http.js';
import * as admin from '../services/adminService.js';

const router = Router();

router.get('/admin/tutors', asyncHandler(async (req, res) => {
  res.json(await admin.listTutors(req.user, req.query, requestMeta(req)));
}));

router.patch('/admin/tutors/:id', asyncHandler(async (req, res) => {
  res.json(await admin.moderateTutor(req.user, Number(req.params.id), req.body, requestMeta(req)));
}));

router.patch('/admin/documents/:id', asyncHandler(async (req, res) => {
  res.json(await admin.moderateDocument(req.user, Number(req.params.id), req.body, requestMeta(req)));
}));

router.delete('/admin/reviews/:id', asyncHandler(async (req, res) => {
  res.json(await admin.removeReview(req.user, Number(req.params.id), requestMeta(req)));
}));

router.post('/admin/dictionaries/:kind', asyncHandler(async (req, res) => {
  const item = await admin.createDictionary(req.params.kind, req.body);
  res.status(201).json(item);
}));

router.put('/admin/dictionaries/:kind/:id', asyncHandler(async (req, res) => {
  res.json(await admin.updateDictionary(req.params.kind, Number(req.params.id), req.body));
}));

router.delete('/admin/dictionaries/:kind/:id', asyncHandler(async (req, res) => {
  await admin.deleteDictionary(req.params.kind, Number(req.params.id));
  res.status(204).end();
}));

router.post('/admin/users/:id/block', asyncHandler(async (req, res) => {
  res.json(await admin.blockUser(req.user, Number(req.params.id), req.body, requestMeta(req)));
}));

router.post('/admin/users/:id/unblock', asyncHandler(async (req, res) => {
  res.json(await admin.unblockUser(req.user, Number(req.params.id), req.body || {}, requestMeta(req)));
}));

router.get('/admin/cases/:bookingId', asyncHandler(async (req, res) => {
  res.json(await admin.getCase(req.user, Number(req.params.bookingId), requestMeta(req)));
}));

export default router;
