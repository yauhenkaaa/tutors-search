import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const flagPath = path.join(here, '.integration-ready');
const schemaPath = path.resolve(here, '../../db/schema.sql');

function adminUrl() {
  const port = process.env.TEST_DB_PORT || '5432';
  return `postgres://tutors:tutors@127.0.0.1:${port}/postgres`;
}

function testUrl() {
  const port = process.env.TEST_DB_PORT || '5432';
  return `postgres://tutors:tutors@127.0.0.1:${port}/tutors_test`;
}

async function connect(connectionString) {
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 2000 });
  await client.connect();
  return client;
}

async function connectRetry(connectionString) {
  let last;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      return await connect(connectionString);
    } catch (err) {
      last = err;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw last;
}

export default async function setup() {
  if (process.env.INTEGRATION_DB !== '1') {
    fs.writeFileSync(flagPath, '0');
    return;
  }
  let admin;
  try {
    admin = await connectRetry(adminUrl());
  } catch (err) {
    fs.writeFileSync(flagPath, '0');
    console.error(`integration database is not reachable: ${err.message}`);
    return;
  }
  try {
    await admin.query(`
      SELECT pg_terminate_backend(pid)
      FROM pg_stat_activity
      WHERE datname = 'tutors_test' AND pid <> pg_backend_pid()
    `);
    await admin.query('DROP DATABASE IF EXISTS tutors_test');
    await admin.query('CREATE DATABASE tutors_test');
  } finally {
    await admin.end();
  }
  const db = await connect(testUrl());
  try {
    await db.query(fs.readFileSync(schemaPath, 'utf8'));
  } finally {
    await db.end();
  }
  fs.writeFileSync(flagPath, '1');
}
