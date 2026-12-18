import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { config } from '../src/config.js';

const schemaPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../db/schema.sql');
const sql = fs.readFileSync(schemaPath, 'utf8');
const client = new pg.Client({ connectionString: config.databaseUrl });

await client.connect();
try {
  await client.query(sql);
  console.log(`schema applied from ${schemaPath}`);
} finally {
  await client.end();
}
