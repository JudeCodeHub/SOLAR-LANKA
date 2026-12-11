import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

import { ClerkVerificationService } from './clerk-verification.service.js';
import { UsersService } from './users.service.js';

/**
 * Ported from the FastAPI backend's `app/api/dependencies.py::require_local_user`:
 * verify identity, then provision/load the local user, then reject a
 * suspended account or an inactive provider state.
 */
@Injectable()
export class RequireLocalUserGuard implements CanActivate {
  constructor(
    private readonly clerk: ClerkVerificationService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: unknown }>();
    const identity = await this.clerk.verify(request.headers.authorization);
    const user = await this.users.provisionUser(identity);
    if (user.isSuspended || user.providerState !== 'active') {
      throw new ForbiddenException();
    }
    request.user = user;
    return true;
  }
}
