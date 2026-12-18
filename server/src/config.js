import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

function loadEnvFile() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, '../../.env'),
    path.resolve(here, '../.env'),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"'))
        || (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
    break;
  }
}

loadEnvFile();

const rawPool = Number(process.env.PG_POOL_MAX ?? 20);
const poolMax = Math.min(50, Math.max(1, Number.isFinite(rawPool) ? rawPool : 20));

const ConfigSchema = z.object({
  port: z.number().int().positive(),
  databaseUrl: z.string().min(1),
  redisUrl: z.string().min(1),
  jwtAccessSecret: z.string().min(1),
  jwtRefreshSecret: z.string().min(1),
  pgcryptoKey: z.string().min(1),
  s3Endpoint: z.string().min(1),
  s3AccessKey: z.string().min(1),
  s3SecretKey: z.string().min(1),
  s3Bucket: z.string().min(1),
  s3Region: z.string().min(1),
  clientOrigin: z.string().min(1),
  nodeEnv: z.string().min(1),
  poolMax: z.number().int().min(1).max(50),
});

export const config = ConfigSchema.parse({
  port: Number(process.env.PORT || 3000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://tutors:tutors@localhost:5432/tutors',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
  pgcryptoKey: process.env.PGCRYPTO_KEY || 'dev-pgcrypto-key',
  s3Endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
  s3AccessKey: process.env.S3_ACCESS_KEY || 'minioadmin',
  s3SecretKey: process.env.S3_SECRET_KEY || 'minioadmin',
  s3Bucket: process.env.S3_BUCKET || 'tutor-docs',
  s3Region: process.env.S3_REGION || 'us-east-1',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  nodeEnv: process.env.NODE_ENV || 'development',
  poolMax,
});

export const validateResponses = config.nodeEnv !== 'production';
