import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      'password',
      'password_hash',
      'req.headers.authorization',
      'req.headers.cookie',
      'body.password',
      '*.password',
      '*.password_hash',
      'PGCRYPTO_KEY',
      'JWT_ACCESS_SECRET',
      'JWT_REFRESH_SECRET',
      'S3_SECRET_KEY',
    ],
    censor: '[redacted]',
  },
});
