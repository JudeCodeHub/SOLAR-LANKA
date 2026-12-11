import { PUBLIC_MESSAGES, ErrorCode } from './error-codes.js';

/**
 * An expected state conflict; callers supply a fixed, user-safe message only.
 * Ported from the FastAPI backend's `app/api/errors.py::BusinessConflict`.
 */
export class BusinessConflict extends Error {
  readonly publicMessage: string;

  constructor(publicMessage: string = PUBLIC_MESSAGES[ErrorCode.CONFLICT]) {
    const message = publicMessage.trim() || PUBLIC_MESSAGES[ErrorCode.CONFLICT];
    super(message);
    this.publicMessage = message;
  }
}
