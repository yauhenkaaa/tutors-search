import { Router } from 'express';
import { asyncHandler, requestMeta } from '../http.js';
import { ownBooking, ownStudentReview } from '../middleware/ownership.js';
import * as auth from '../services/authService.js';
import * as bookings from '../services/bookingService.js';
import * as reviews from '../services/reviewService.js';

const router = Router();

router.patch('/student/profile', asyncHandler(async (req, res) => {
  res.json(await auth.updateStudent(req.user.id, req.body));
}));

router.post('/bookings', asyncHandler(async (req, res) => {
  const booking = await bookings.createBooking(req.user.id, req.body, requestMeta(req));
  res.status(201).json(booking);
}));

router.get('/student/bookings', asyncHandler(async (req, res) => {
  res.json(await bookings.listForStudent(req.user.id, req.query));
}));

router.post('/bookings/:id/cancel', ownBooking('student'), asyncHandler(async (req, res) => {
  res.json(await bookings.cancel(req.user.id, Number(req.params.id), requestMeta(req)));
}));

router.patch('/reviews/:id', ownStudentReview, asyncHandler(async (req, res) => {
  res.json(await reviews.updateReview(req.user.id, req.review, req.body));
}));

export default router;
