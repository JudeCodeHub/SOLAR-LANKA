import { BadRequestException } from '@nestjs/common';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The `Idempotency-Key` header, validated the way FastAPI validates a `UUID | None` header. */
export function parseIdempotencyKey(raw: string | undefined): string | null {
  if (raw === undefined || raw === '') return null;
  if (!UUID_PATTERN.test(raw)) {
    throw new BadRequestException('Idempotency-Key must be a UUID.');
  }
  return raw.toLowerCase();
}
