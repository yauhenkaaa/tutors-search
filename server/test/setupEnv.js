const dbPort = process.env.TEST_DB_PORT || '5432';
const redisPort = process.env.TEST_REDIS_PORT || '6379';

process.env.DATABASE_URL = `postgres://tutors:tutors@127.0.0.1:${dbPort}/tutors_test`;
process.env.REDIS_URL = `redis://127.0.0.1:${redisPort}`;
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.PGCRYPTO_KEY = 'test-pgcrypto-key';
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
process.env.S3_ENDPOINT = 'http://127.0.0.1:9000';
process.env.S3_ACCESS_KEY = 'minioadmin';
process.env.S3_SECRET_KEY = 'minioadmin';
process.env.S3_BUCKET = 'tutor-docs';
process.env.S3_REGION = 'us-east-1';
