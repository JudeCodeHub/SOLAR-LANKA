import { PUBLIC_MESSAGES, ErrorCode } from './error-codes.js';

/** An expected state conflict. Pass only a fixed message that is safe to show. */
export class BusinessConflict extends Error {
  readonly publicMessage: string;

  constructor(publicMessage: string = PUBLIC_MESSAGES[ErrorCode.CONFLICT]) {
    const message = publicMessage.trim() || PUBLIC_MESSAGES[ErrorCode.CONFLICT];
    super(message);
    this.publicMessage = message;
  }
}
