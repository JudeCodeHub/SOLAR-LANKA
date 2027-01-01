import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

import { BusinessConflict } from '../errors/business-conflict.exception.js';
import {
  ErrorCode,
  ERROR_STATUS_CODES,
  PUBLIC_MESSAGES,
  STATUS_TO_ERROR_CODE,
  type ValidationIssue,
} from '../errors/error-codes.js';
import { ValidationException } from '../errors/validation.exception.js';

/** Every failure is answered as `{"error": {code, message, issues}}`, never with raw details. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof BusinessConflict) {
      this.send(response, ErrorCode.CONFLICT, exception.publicMessage, []);
      return;
    }

    if (exception instanceof ValidationException) {
      this.send(
        response,
        ErrorCode.VALIDATION_ERROR,
        undefined,
        exception.issues,
      );
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code =
        STATUS_TO_ERROR_CODE.get(status) ??
        (status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.BAD_REQUEST);
      // Every 401 in the Python original carries this same header; nothing else sets one.
      const headers: Record<string, string> =
        code === ErrorCode.UNAUTHENTICATED
          ? { 'WWW-Authenticate': 'Bearer' }
          : {};
      if (code === ErrorCode.VALIDATION_ERROR) {
        this.send(
          response,
          code,
          undefined,
          [
            {
              location: [],
              code: 'invalid_value',
              message: 'Enter a valid value.',
            },
          ],
          headers,
        );
        return;
      }
      this.send(response, code, undefined, [], headers);
      return;
    }

    // An id or number the database cannot read is the caller's mistake.
    const thrown = exception as { code?: string; cause?: { code?: string } };
    const dbCode = thrown?.cause?.code ?? thrown?.code;
    if (dbCode === '22P02') {
      this.send(response, ErrorCode.NOT_FOUND, undefined, []);
      return;
    }
    if (dbCode === '22003') {
      this.send(response, ErrorCode.VALIDATION_ERROR, undefined, [
        {
          location: [],
          code: 'invalid_value',
          message: 'Enter a smaller number.',
        },
      ]);
      return;
    }

    // Do not log exception strings, SQL, request bodies, query strings, or credentials.
    this.logger.error('Unexpected request failure');
    this.send(response, ErrorCode.INTERNAL_ERROR, undefined, []);
  }

  private send(
    response: Response,
    code: ErrorCode,
    message: string | undefined,
    issues: ValidationIssue[],
    headers: Record<string, string> = {},
  ): void {
    response
      .status(ERROR_STATUS_CODES[code])
      .set(headers)
      .json({
        error: { code, message: message ?? PUBLIC_MESSAGES[code], issues },
      });
  }
}
