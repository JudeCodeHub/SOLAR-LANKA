import { StandardSchemaValidationPipe } from '@nestjs/common';

import { ValidationException } from '../errors/validation.exception.js';

/** Validates request input against its schema and reports failures as `{location, code, message}`. */
export function createGlobalValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new ValidationException(
        issues.map((issue) => ({
          location: (issue.path ?? []).map((segment) =>
            typeof segment === 'object' && segment !== null
              ? segment.key
              : segment,
          ) as (string | number)[],
          code: 'invalid_value',
          message: issue.message,
        })),
      ),
  });
}
