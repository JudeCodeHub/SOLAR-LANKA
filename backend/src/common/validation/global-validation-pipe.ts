import { StandardSchemaValidationPipe } from '@nestjs/common';

import { ValidationException } from '../errors/validation.exception.js';

/**
 * Validates `@Body/@Query/@Param({ schema })` arguments (Zod or any Standard
 * Schema), and reshapes failures into the same `{location, code, message}`
 * issue shape the FastAPI backend's `app/api/errors.py` produced.
 */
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
