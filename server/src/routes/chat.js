import { Router } from 'express';
import { asyncHandler, requestMeta } from '../http.js';
import { ownChat } from '../middleware/ownership.js';
import * as chats from '../services/chatService.js';

const router = Router();

router.get('/chats', asyncHandler(async (req, res) => {
  res.json(await chats.list(req.user.id, req.query));
}));

router.get('/chats/:id/messages', ownChat, asyncHandler(async (req, res) => {
  res.json(await chats.history(req.chat, req.query));
}));

router.post('/chats/:id/messages', ownChat, asyncHandler(async (req, res) => {
  const message = await chats.send(req.user, req.chat, req.body.text, requestMeta(req));
  res.status(201).json(message);
}));

export default router;
