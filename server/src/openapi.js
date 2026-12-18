import fs from 'node:fs';
import yaml from 'js-yaml';

// OpenAPI 3.0 allows `nullable: true` next to `allOf` without `type`.
// AJV rejects that combination, so those nodes are rewritten to anyOf in memory.
function fixNullable(schema) {
  if (!schema || typeof schema !== 'object') return;
  if (Array.isArray(schema)) {
    schema.forEach(fixNullable);
    return;
  }
  if (schema.nullable === true && schema.type == null) {
    const branch = { ...schema };
    delete branch.nullable;
    for (const key of Object.keys(schema)) delete schema[key];
    schema.anyOf = [branch, { type: 'null' }];
  }
  for (const value of Object.values(schema)) fixNullable(value);
}

export function loadApiSpec(file) {
  const document = yaml.load(fs.readFileSync(file, 'utf8'));
  fixNullable(document);
  return document;
}
