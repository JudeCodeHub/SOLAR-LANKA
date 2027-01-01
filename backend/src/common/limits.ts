import { z } from 'zod';

/** The largest single price or charge, in LKR. */
export const MAX_AMOUNT = 1e9;

/** Only web addresses, so a stored link can never run script. */
export const WebAddress = z
  .string()
  .trim()
  .pipe(z.url({ protocol: /^https?$/ }));
