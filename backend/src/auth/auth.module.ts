import { Module } from '@nestjs/common';

import { ClerkVerificationService } from './clerk-verification.service.js';
import { RequireLocalUserGuard } from './require-local-user.guard.js';
import { UsersService } from './users.service.js';

@Module({
  providers: [ClerkVerificationService, UsersService, RequireLocalUserGuard],
  exports: [ClerkVerificationService, UsersService, RequireLocalUserGuard],
})
export class AuthModule {}
