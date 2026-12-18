import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@aws-sdk/client-s3', () => {
  const send = vi.fn();
  function S3Client() {}
  S3Client.prototype.send = send;
  S3Client.send = send;
  class PutObjectCommand {
    constructor(input) { this.input = input; }
  }
  class DeleteObjectCommand {
    constructor(input) { this.input = input; }
  }
  return { S3Client, PutObjectCommand, DeleteObjectCommand };
});

import { S3Client } from '@aws-sdk/client-s3';
import { deleteObject, objectUrl, putObject } from '../../src/storage/s3.js';

describe('object storage', () => {
  beforeEach(() => {
    S3Client.send.mockReset();
  });

  it('builds a path-style url without calling the network', () => {
    expect(objectUrl('tutors/5/file name')).toBe('http://127.0.0.1:9000/tutor-docs/tutors/5/file%20name');
    expect(objectUrl('')).toBeNull();
  });

  it('uploads an object and treats a missing delete as success', async () => {
    S3Client.send.mockResolvedValueOnce({});
    await putObject({ key: 'tutors/5/file', body: Buffer.from('abc'), contentType: 'image/png' });
    expect(S3Client.send.mock.calls[0][0].input).toMatchObject({
      Key: 'tutors/5/file',
      ContentType: 'image/png',
    });

    S3Client.send.mockRejectedValueOnce(Object.assign(new Error('missing'), { name: 'NoSuchKey' }));
    await expect(deleteObject('tutors/5/file')).resolves.toBeUndefined();
  });

  it('reports a storage outage as 503', async () => {
    S3Client.send.mockRejectedValueOnce(new Error('down'));
    await expect(putObject({
      key: 'tutors/5/file',
      body: Buffer.from('abc'),
      contentType: 'image/png',
    })).rejects.toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE' });
  });
});
