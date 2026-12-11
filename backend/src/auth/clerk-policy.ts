/** Clerk identity integration contract, ported from the FastAPI backend's `clerk_policy.py`. */

export const CLERK_MAX_CLOCK_SKEW_MS = 5_000;
export const CLERK_REQUIRED_CLAIMS = [
  'iss',
  'sub',
  'sid',
  'exp',
  'nbf',
  'iat',
  'azp',
] as const;
