/** Ported from the FastAPI backend's `app/api/schemas/errors.py`. */

export enum ErrorCode {
  BAD_REQUEST = 'bad_request',
  UNAUTHENTICATED = 'unauthenticated',
  FORBIDDEN = 'forbidden',
  NOT_FOUND = 'not_found',
  METHOD_NOT_ALLOWED = 'method_not_allowed',
  CONFLICT = 'conflict',
  VALIDATION_ERROR = 'validation_error',
  RATE_LIMITED = 'rate_limited',
  INTERNAL_ERROR = 'internal_error',
  SERVICE_UNAVAILABLE = 'service_unavailable',
}

export const ERROR_STATUS_CODES: Readonly<Record<ErrorCode, number>> = {
  [ErrorCode.BAD_REQUEST]: 400,
  [ErrorCode.UNAUTHENTICATED]: 401,
  [ErrorCode.FORBIDDEN]: 403,
  [ErrorCode.NOT_FOUND]: 404,
  [ErrorCode.METHOD_NOT_ALLOWED]: 405,
  [ErrorCode.CONFLICT]: 409,
  [ErrorCode.VALIDATION_ERROR]: 422,
  [ErrorCode.RATE_LIMITED]: 429,
  [ErrorCode.INTERNAL_ERROR]: 500,
  [ErrorCode.SERVICE_UNAVAILABLE]: 503,
};

export const STATUS_TO_ERROR_CODE: ReadonlyMap<number, ErrorCode> = new Map(
  Object.entries(ERROR_STATUS_CODES).map(([code, status]) => [
    status,
    code as ErrorCode,
  ]),
);

export const PUBLIC_MESSAGES: Readonly<Record<ErrorCode, string>> = {
  [ErrorCode.BAD_REQUEST]: 'The request could not be processed.',
  [ErrorCode.UNAUTHENTICATED]: 'Authentication is required.',
  [ErrorCode.FORBIDDEN]: 'You do not have permission to perform this action.',
  [ErrorCode.NOT_FOUND]: 'The requested resource was not found.',
  [ErrorCode.METHOD_NOT_ALLOWED]: 'This request method is not allowed.',
  [ErrorCode.CONFLICT]: 'The action conflicts with the current resource state.',
  [ErrorCode.VALIDATION_ERROR]: 'Request validation failed.',
  [ErrorCode.RATE_LIMITED]: 'Too many requests. Please try again later.',
  [ErrorCode.INTERNAL_ERROR]:
    'An unexpected error occurred. Please try again later.',
  [ErrorCode.SERVICE_UNAVAILABLE]: 'The service is temporarily unavailable.',
};

export interface ValidationIssue {
  location: (string | number)[];
  code: string;
  message: string;
}
