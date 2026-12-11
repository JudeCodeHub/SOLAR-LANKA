import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

import type { AppUser } from '../auth/users.service.js';
import { Action, Scope, requiredScopes } from '../permissions/permissions.js';

/**
 * Ported from the FastAPI backend's `app/api/dependencies.py::require_company_reviewer`.
 * Requires `RequireLocalUserGuard` to run first (it attaches `request.user`).
 */
@Injectable()
export class RequireCompanyReviewerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user: AppUser }>();
    if (
      !requiredScopes(Action.COMPANY_REVIEW, request.user.role).has(
        Scope.PLATFORM,
      )
    ) {
      throw new ForbiddenException();
    }
    return true;
  }
}
