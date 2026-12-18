import { DeleteObjectCommand, PutBucketPolicyCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { logger } from '../logger.js';

let client;

function s3() {
  if (!client) {
    client = new S3Client({
      region: config.s3Region,
      endpoint: config.s3Endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.s3AccessKey,
        secretAccessKey: config.s3SecretKey,
      },
    });
  }
  return client;
}

let avatarPolicyReady = false;

export async function ensureAvatarReadable() {
  if (avatarPolicyReady) return;
  const policy = {
    Version: '2012-10-17',
    Statement: [{
      Sid: 'PublicAvatarRead',
      Effect: 'Allow',
      Principal: '*',
      Action: ['s3:GetObject'],
      Resource: [`arn:aws:s3:::${config.s3Bucket}/avatars/*`],
    }],
  };
  try {
    await s3().send(new PutBucketPolicyCommand({
      Bucket: config.s3Bucket,
      Policy: JSON.stringify(policy),
    }));
    avatarPolicyReady = true;
  } catch (err) {
    throw unavailable(err);
  }
}

function unavailable(err) {
  logger.warn({ err: err?.name || 's3', status: err?.$metadata?.httpStatusCode }, 'object storage request failed');
  return new HttpError(503, 'SERVICE_UNAVAILABLE', 'Хранилище файлов недоступно', [
    { message: 'Не удалось обратиться к объектному хранилищу' },
  ]);
}

export async function putObject({ key, body, contentType }) {
  try {
    await s3().send(new PutObjectCommand({
      Bucket: config.s3Bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      ContentLength: body.length,
    }));
  } catch (err) {
    throw unavailable(err);
  }
}

export async function deleteObject(key) {
  try {
    await s3().send(new DeleteObjectCommand({
      Bucket: config.s3Bucket,
      Key: key,
    }));
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode;
    if (status === 404 || err?.name === 'NoSuchKey' || err?.name === 'NotFound') return;
    throw unavailable(err);
  }
}

export function objectUrl(key) {
  if (!key || !config.s3Endpoint) return null;
  const base = config.s3Endpoint.replace(/\/$/, '');
  const encoded = String(key).split('/').map(encodeURIComponent).join('/');
  return `${base}/${config.s3Bucket}/${encoded}`;
}
