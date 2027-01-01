import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

import type { AppUser } from '../auth/users.service.js';
import { Action, Scope, requiredScopes } from '../permissions/permissions.js';

/** Allows company reviewers only. Runs after `RequireLocalUserGuard`. */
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
