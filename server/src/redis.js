import Redis from 'ioredis';
import { config } from './config.js';
import { logger } from './logger.js';

let client = null;
const memoryKv = new Map();
const memorySets = new Map();

function memoryGet(key) {
  const row = memoryKv.get(key);
  if (!row) return null;
  if (row.exp <= Date.now()) {
    memoryKv.delete(key);
    return null;
  }
  return row.value;
}

export function getRedis() {
  return client;
}

export async function initRedis() {
  if (client) return client;
  const redis = new Redis(config.redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    connectTimeout: 1000,
    retryStrategy: () => null,
  });
  redis.on('error', (err) => {
    logger.warn({ err: err.message }, 'redis error');
  });
  try {
    await redis.connect();
    await redis.ping();
    client = redis;
    logger.info('redis connected');
    return client;
  } catch (err) {
    logger.warn({ err: err.message }, 'redis unavailable, memory fallback for rate limit and blocklist');
    try {
      redis.disconnect();
    } catch {
      /* already closed */
    }
    client = null;
    return null;
  }
}

export async function kvSet(key, value, ttlSec) {
  if (client) {
    await client.set(key, value, 'EX', ttlSec);
    return;
  }
  memoryKv.set(key, { value: String(value), exp: Date.now() + ttlSec * 1000 });
}

export async function kvGet(key) {
  if (client) return client.get(key);
  return memoryGet(key);
}

export async function kvDel(key) {
  if (client) {
    await client.del(key);
    return;
  }
  memoryKv.delete(key);
}

export async function setAdd(key, member, ttlSec) {
  if (client) {
    await client.sadd(key, member);
    await client.expire(key, ttlSec);
    return;
  }
  const bucket = memorySets.get(key) ?? new Map();
  bucket.set(member, Date.now() + ttlSec * 1000);
  memorySets.set(key, bucket);
}

export async function setMembers(key) {
  if (client) return client.smembers(key);
  const bucket = memorySets.get(key);
  if (!bucket) return [];
  const now = Date.now();
  const members = [];
  for (const [member, exp] of bucket) {
    if (exp <= now) bucket.delete(member);
    else members.push(member);
  }
  return members;
}

export async function closeRedis() {
  if (!client) return;
  client.disconnect();
  client = null;
}
