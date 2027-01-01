import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

import { BetterAuthVerificationService } from './better-auth-verification.service.js';
import { UsersService } from './users.service.js';

/** Verifies identity, loads the local user, and rejects suspended or inactive accounts. */
@Injectable()
export class RequireLocalUserGuard implements CanActivate {
  constructor(
    private readonly betterAuth: BetterAuthVerificationService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: unknown }>();
    const identity = await this.betterAuth.verify(
      request.headers.authorization,
    );
    const user = await this.users.provisionUser(identity);
    if (user.isSuspended || user.providerState !== 'active') {
      throw new ForbiddenException();
    }
    request.user = user;
    return true;
  }
}
