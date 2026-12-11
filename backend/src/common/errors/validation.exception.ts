import type { ValidationIssue } from './error-codes.js';

/** Carries field-level issues through to the global filter's validation_error response. */
export class ValidationException extends Error {
  constructor(readonly issues: ValidationIssue[]) {
    super('Request validation failed.');
  }
}
