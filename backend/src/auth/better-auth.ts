import { betterAuth } from 'better-auth';
import { bearer } from 'better-auth/plugins';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';

import * as schema from '../db/schema/index.js';

export type BetterAuthInstance = ReturnType<typeof createBetterAuth>;

export function createBetterAuth(options: {
  databaseUrl: string;
  trustedOrigins: string[];
  baseURL?: string;
  googleClientId?: string;
  googleClientSecret?: string;
}) {
  const db = drizzle(options.databaseUrl, { schema });
  return betterAuth({
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    baseURL: options.baseURL,
    emailAndPassword: { enabled: true },
    trustedOrigins: options.trustedOrigins,
    socialProviders:
      options.googleClientId && options.googleClientSecret
        ? {
            google: {
              clientId: options.googleClientId,
              clientSecret: options.googleClientSecret,
            },
          }
        : undefined,
    plugins: [bearer()],
  });
}
