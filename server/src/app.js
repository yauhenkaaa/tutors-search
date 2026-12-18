import path from 'node:path';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { middleware as openapiValidator } from 'express-openapi-validator';
import helmet from 'helmet';
import multer from 'multer';
import client from 'prom-client';
import { Server } from 'socket.io';
import { config } from './config.js';
import { loadApiSpec } from './openapi.js';
import { pool } from './db.js';
import { logger } from './logger.js';
import { authenticate, authorize } from './middleware/auth.js';
import { initLimiters } from './middleware/rateLimit.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { closeRedis, initRedis } from './redis.js';
import adminRoutes from './routes/admin.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import chatRoutes from './routes/chat.js';
import ownerRoutes from './routes/owner.js';
import studentRoutes from './routes/student.js';
import tutorRoutes from './routes/tutor.js';
import { attachChat } from './ws/chat.js';

const specPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../openapi/openapi.yaml');

let httpDuration = client.register.getSingleMetric('http_request_duration_seconds');
if (!httpDuration) {
  client.collectDefaultMetrics();
  httpDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Длительность HTTP-запросов',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
  });
}

function metrics(req, res, next) {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    if (req.path === '/metrics') return;
    const seconds = Number(process.hrtime.bigint() - started) / 1e9;
    const route = req.openapi?.openApiRoute || req.path || 'unknown';
    httpDuration.observe({ method: req.method, route, status: String(res.statusCode) }, seconds);
  });
  next();
}

export async function createApp() {
  await initRedis();
  initLimiters();
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({
    origin: config.clientOrigin,
    credentials: true,
    exposedHeaders: ['Retry-After'],
  }));
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      logger.info({
        method: req.method,
        path: req.path,
        status: res.statusCode,
        ms: Date.now() - started,
      }, 'request');
    });
    next();
  });
  app.use(metrics);

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/metrics', async (_req, res) => {
    res.set('Content-Type', client.register.contentType);
    res.end(await client.register.metrics());
  });

  app.use((req, res, next) => {
    const missingRefresh = (req.path === '/api/v1/auth/refresh' || req.path === '/api/v1/auth/logout')
      && req.method === 'POST'
      && !req.cookies?.refresh_token;
    if (missingRefresh) {
      res.status(401).type('application/json').send(JSON.stringify({
        code: 'UNAUTHORIZED',
        message: 'Нужна cookie refresh_token',
        details: [],
      }));
      return;
    }
    next();
  });

  app.use(...openapiValidator({
    apiSpec: loadApiSpec(specPath),
    validateApiSpec: false,
    validateRequests: {
      allowUnknownQueryParameters: false,
      coerceTypes: true,
    },
    validateResponses: config.nodeEnv !== 'production',
    validateSecurity: false,
    fileUploader: {
      storage: multer.memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    },
  }));

  app.use(authenticate);
  app.use(authorize);
  app.use('/api/v1', authRoutes);
  app.use('/api/v1', catalogRoutes);
  app.use('/api/v1', tutorRoutes);
  app.use('/api/v1', studentRoutes);
  app.use('/api/v1', chatRoutes);
  app.use('/api/v1', adminRoutes);
  app.use('/api/v1', ownerRoutes);
  app.use(notFound);
  app.use(errorHandler);

  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigin, credentials: true },
  });
  attachChat(io);
  return { app, httpServer, io };
}

export async function shutdown(ctx) {
  if (ctx?.io) ctx.io.close();
  if (ctx?.httpServer?.listening) {
    await new Promise((resolve) => ctx.httpServer.close(resolve));
  }
  await pool.end();
  await closeRedis();
}
