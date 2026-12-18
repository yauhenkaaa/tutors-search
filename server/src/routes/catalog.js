import { Router } from 'express';
import { asyncHandler, requestMeta } from '../http.js';
import { limitSearch } from '../middleware/rateLimit.js';
import * as catalog from '../services/catalogService.js';
import * as reviews from '../services/reviewService.js';

const router = Router();

router.get('/tutors/search', limitSearch, asyncHandler(async (req, res) => {
  res.json(await catalog.search(req.query));
}));

router.get('/tutors/:id', asyncHandler(async (req, res) => {
  res.json(await catalog.getTutor(Number(req.params.id)));
}));

router.get('/tutors/:id/slots', asyncHandler(async (req, res) => {
  res.json(await catalog.listSlots(Number(req.params.id), req.query));
}));

router.get('/tutors/:id/reviews', asyncHandler(async (req, res) => {
  res.json(await catalog.listReviews(Number(req.params.id), req.query));
}));

router.post('/tutors/:id/reviews', asyncHandler(async (req, res) => {
  const review = await reviews.createReview(
    req.user.id,
    Number(req.params.id),
    req.body,
    requestMeta(req),
  );
  res.status(201).json(review);
}));

router.get('/content/pages/:slug', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400');
  res.json(await catalog.contentPage(req.params.slug));
}));

router.get('/dictionaries/subjects', asyncHandler(async (_req, res) => {
  res.json(await catalog.listSubjects());
}));

router.get('/dictionaries/cities', asyncHandler(async (_req, res) => {
  res.json(await catalog.listCities());
}));

router.get('/dictionaries/metro-stations', asyncHandler(async (req, res) => {
  res.json(await catalog.listMetro(req.query.city_id ? Number(req.query.city_id) : null));
}));

router.get('/dictionaries/categories', asyncHandler(async (_req, res) => {
  res.json(await catalog.listCategories());
}));

export default router;
