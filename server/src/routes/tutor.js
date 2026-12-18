import { Router } from 'express';
import { asyncHandler, requestMeta } from '../http.js';
import { ownBooking, ownDocument, ownSlot, ownTutorReview } from '../middleware/ownership.js';
import * as bookings from '../services/bookingService.js';
import * as reviews from '../services/reviewService.js';
import * as tutors from '../services/tutorService.js';

const router = Router();

router.put('/tutor/profile', asyncHandler(async (req, res) => {
  res.json(await tutors.saveProfile(req.user.id, req.body, requestMeta(req)));
}));

router.post('/tutor/slots', asyncHandler(async (req, res) => {
  const slot = await tutors.createSlot(req.user.id, req.body.start_time, requestMeta(req));
  res.status(201).json(slot);
}));

router.delete('/tutor/slots/:id', ownSlot, asyncHandler(async (req, res) => {
  await tutors.removeSlot(req.user.id, req.slot, requestMeta(req));
  res.status(204).end();
}));

router.post('/tutor/documents', asyncHandler(async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  const file = files.find((item) => item.fieldname === 'file') || files[0];
  const document = await tutors.uploadDocument(req.user.id, file, requestMeta(req));
  res.status(201).json(document);
}));

router.delete('/tutor/documents/:id', ownDocument, asyncHandler(async (req, res) => {
  await tutors.removeDocument(req.user.id, req.document);
  res.status(204).end();
}));

router.get('/tutor/bookings', asyncHandler(async (req, res) => {
  res.json(await bookings.listForTutor(req.user.id, req.query));
}));

router.patch('/tutor/bookings/:id', ownBooking('tutor'), asyncHandler(async (req, res) => {
  res.json(await bookings.decide(req.user.id, Number(req.params.id), req.body, requestMeta(req)));
}));

router.post('/reviews/:id/reply', ownTutorReview, asyncHandler(async (req, res) => {
  const reply = await reviews.reply(req.user.id, req.review, req.body.text);
  res.status(201).json(reply);
}));

export default router;
