import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { BetterAuthVerificationService } from './better-auth-verification.service.js';
import { createBetterAuth } from './better-auth.js';
import { BETTER_AUTH } from './better-auth.tokens.js';
import { RequireLocalUserGuard } from './require-local-user.guard.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: BETTER_AUTH,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        createBetterAuth({
          databaseUrl: config.getOrThrow<string>('DATABASE_URL'),
          trustedOrigins: (
            config.get<string>('CORS_ORIGINS') ?? 'http://localhost:3001'
          ).split(','),
          baseURL:
            config.get<string>('BETTER_AUTH_URL') ?? 'http://localhost:3000',
          googleClientId: config.get<string>('GOOGLE_CLIENT_ID'),
          googleClientSecret: config.get<string>('GOOGLE_CLIENT_SECRET'),
        }),
    },
    BetterAuthVerificationService,
    UsersService,
    RequireLocalUserGuard,
  ],
  exports: [
    BETTER_AUTH,
    BetterAuthVerificationService,
    UsersService,
    RequireLocalUserGuard,
  ],
})
export class AuthModule {}
