import { BadRequestException } from '@nestjs/common';

interface JsonSchemaProperty {
  type?: 'string' | 'boolean' | 'number' | 'integer';
  enum?: Array<string | number | boolean>;
  maxLength?: number;
}

interface IntakeJsonSchema {
  type?: string;
  required?: string[];
  properties?: Record<string, JsonSchemaProperty>;
}

const MAX_KEYS = 30;
const DEFAULT_MAX_STRING_LENGTH = 2000;
const ALLOWED_EXTRA_KEYS = new Set(['details']);

/**
 * Validates customer intakeResponses against the service's JSON Schema stored in DB.
 * Rejects unknown keys (except optional free-text `details`), enforces types, enums, and lengths.
 * Only enforces `required` keys that are also declared in `properties` so legacy schemas
 * referencing top-level request fields (e.g. `urgency`) do not lock out valid submissions.
 */
export function validateIntakeResponses(
  schemaRaw: unknown,
  responsesRaw: unknown,
): Record<string, string | number | boolean | null> {
  if (!responsesRaw || typeof responsesRaw !== 'object' || Array.isArray(responsesRaw)) {
    throw new BadRequestException('intakeResponses must be a JSON object');
  }

  const responses = responsesRaw as Record<string, unknown>;
  const keys = Object.keys(responses);
  if (keys.length > MAX_KEYS) {
    throw new BadRequestException(`intakeResponses exceeds maximum of ${MAX_KEYS} fields`);
  }

  const schema = (schemaRaw && typeof schemaRaw === 'object' ? schemaRaw : {}) as IntakeJsonSchema;
  const properties = schema.properties && typeof schema.properties === 'object' ? schema.properties : {};
  const required = Array.isArray(schema.required) ? schema.required : [];

  const sanitized: Record<string, string | number | boolean | null> = {};

  for (const key of keys) {
    const value = responses[key];
    if (value === undefined || value === null || value === '') {
      continue;
    }

    const prop = properties[key];
    if (!prop) {
      if (ALLOWED_EXTRA_KEYS.has(key)) {
        if (typeof value !== 'string') {
          throw new BadRequestException(`Field '${key}' must be a string`);
        }
        if (value.length > DEFAULT_MAX_STRING_LENGTH) {
          throw new BadRequestException(
            `Field '${key}' exceeds maximum length of ${DEFAULT_MAX_STRING_LENGTH} characters`,
          );
        }
        sanitized[key] = value.trim();
        continue;
      }
      throw new BadRequestException(`Unknown intake field '${key}'`);
    }

    if (prop.type === 'string') {
      if (typeof value !== 'string') {
        throw new BadRequestException(`Field '${key}' must be a string`);
      }
      const trimmed = value.trim();
      const maxLen = prop.maxLength ?? DEFAULT_MAX_STRING_LENGTH;
      if (trimmed.length > maxLen) {
        throw new BadRequestException(`Field '${key}' exceeds maximum length of ${maxLen} characters`);
      }
      if (Array.isArray(prop.enum) && !prop.enum.includes(trimmed)) {
        throw new BadRequestException(`Invalid value for '${key}'`);
      }
      sanitized[key] = trimmed;
    } else if (prop.type === 'boolean') {
      if (typeof value !== 'boolean') {
        throw new BadRequestException(`Field '${key}' must be a boolean`);
      }
      sanitized[key] = value;
    } else if (prop.type === 'number' || prop.type === 'integer') {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new BadRequestException(`Field '${key}' must be a valid number`);
      }
      if (prop.type === 'integer' && !Number.isInteger(value)) {
        throw new BadRequestException(`Field '${key}' must be an integer`);
      }
      if (Array.isArray(prop.enum) && !prop.enum.includes(value)) {
        throw new BadRequestException(`Invalid value for '${key}'`);
      }
      sanitized[key] = value;
    } else {
      throw new BadRequestException(`Unsupported schema type for field '${key}'`);
    }
  }

  for (const reqKey of required) {
    if (!(reqKey in properties)) {
      continue;
    }
    const val = sanitized[reqKey];
    if (val === undefined || val === null || val === '') {
      throw new BadRequestException(`Missing required intake field '${reqKey}'`);
    }
  }

  return sanitized;
}
