import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const flagPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '.integration-ready');

export function integrationReady() {
  return fs.existsSync(flagPath) && fs.readFileSync(flagPath, 'utf8').trim() === '1';
}
