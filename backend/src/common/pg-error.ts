/** Drizzle wraps the driver's error on `.cause`; unwrap it to read the pg error code/constraint. */
export function pgError(
  error: unknown,
): { code?: string; constraint?: string } | null {
  if (!(error instanceof Error)) return null;
  const cause =
    'cause' in error ? (error as { cause?: unknown }).cause : undefined;
  const candidate = cause instanceof Error ? cause : error;
  if (!('code' in candidate)) return null;
  return candidate as { code?: string; constraint?: string };
}
