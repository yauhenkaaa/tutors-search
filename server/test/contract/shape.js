import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadApiSpec } from '../../src/openapi.js';

const specPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../openapi/openapi.yaml');
const spec = loadApiSpec(specPath);
const schemas = spec.components.schemas;

function resolve(schema) {
  if (!schema) return schema;
  if (schema.$ref) {
    const name = schema.$ref.split('/').pop();
    return schemas[name];
  }
  return schema;
}

function check(schema, value, at, errors) {
  schema = resolve(schema);
  if (!schema) {
    errors.push(`${at} has no schema`);
    return;
  }
  if (schema.anyOf) {
    const matched = schema.anyOf.some((branch) => {
      const local = [];
      check(branch, value, at, local);
      return local.length === 0;
    });
    if (!matched) errors.push(`${at} matches no anyOf branch`);
    return;
  }
  if (schema.allOf) {
    for (const branch of schema.allOf) check(branch, value, at, errors);
  }
  if (value === null) {
    if (schema.nullable === true) return;
    errors.push(`${at} is null`);
    return;
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${at} is outside enum`);
    return;
  }
  if (schema.type === 'object' || schema.properties) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      errors.push(`${at} is not an object`);
      return;
    }
    for (const key of schema.required || []) {
      if (!(key in value)) errors.push(`${at}.${key} is required`);
    }
    if (schema.additionalProperties === false) {
      const allowed = new Set(Object.keys(schema.properties || {}));
      for (const key of Object.keys(value)) {
        if (!allowed.has(key)) errors.push(`${at}.${key} is not in the schema`);
      }
    }
    for (const [key, prop] of Object.entries(schema.properties || {})) {
      if (key in value) check(prop, value[key], `${at}.${key}`, errors);
    }
    return;
  }
  if (schema.type === 'array') {
    if (!Array.isArray(value)) {
      errors.push(`${at} is not an array`);
      return;
    }
    if (schema.minItems != null && value.length < schema.minItems) {
      errors.push(`${at} is shorter than minItems`);
    }
    value.forEach((item, index) => check(schema.items, item, `${at}[${index}]`, errors));
    return;
  }
  if (schema.type === 'string') {
    if (typeof value !== 'string') {
      errors.push(`${at} is not a string`);
      return;
    }
    if (schema.minLength != null && value.length < schema.minLength) errors.push(`${at} is too short`);
    if (schema.maxLength != null && value.length > schema.maxLength) errors.push(`${at} is too long`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${at} fails pattern`);
    if (schema.format === 'date-time' && Number.isNaN(Date.parse(value))) errors.push(`${at} is not a date-time`);
    if (schema.format === 'email' && !value.includes('@')) errors.push(`${at} is not an email`);
    if (schema.format === 'uri' && !/^[a-z][a-z0-9+.-]*:/i.test(value)) errors.push(`${at} is not a uri`);
    return;
  }
  if (schema.type === 'integer') {
    if (!Number.isInteger(value)) {
      errors.push(`${at} is not an integer`);
      return;
    }
    if (schema.minimum != null && value < schema.minimum) errors.push(`${at} is below minimum`);
    if (schema.maximum != null && value > schema.maximum) errors.push(`${at} is above maximum`);
    return;
  }
  if (schema.type === 'number') {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      errors.push(`${at} is not a number`);
      return;
    }
    if (schema.minimum != null && value < schema.minimum) errors.push(`${at} is below minimum`);
    if (schema.maximum != null && value > schema.maximum) errors.push(`${at} is above maximum`);
    return;
  }
  if (schema.type === 'boolean' && typeof value !== 'boolean') {
    errors.push(`${at} is not a boolean`);
  }
}

export function assertSchema(name, value) {
  const errors = [];
  check(schemas[name], value, name, errors);
  if (errors.length) {
    throw new Error(errors.slice(0, 16).join('\n'));
  }
}

export const documentedErrorStatuses = [400, 401, 403, 404, 409, 422, 429];
