import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import type { AppUser } from '../auth/users.service.js';
import { requiredScopes } from './permissions.js';
import type { Action, Scope } from './permissions.js';
import { REQUIRE_ACTION_KEY } from './require-action.decorator.js';

/**
 * Checks that the current user's role (set by `RequireLocalUserGuard`, which
 * must run first) is granted the given scope for the given action. Used for
 * actions scoped to the user themselves (e.g. `Scope.OWNER`), not a company.
 */
@Injectable()
export class ActionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // A method's own @RequireAction wins; otherwise fall back to the controller class's.
    const required = this.reflector.getAllAndOverride<{
      action: Action;
      scope: Scope;
    }>(REQUIRE_ACTION_KEY, [context.getHandler(), context.getClass()]);
    const request = context
      .switchToHttp()
      .getRequest<Request & { user: AppUser }>();
    if (
      !requiredScopes(required.action, request.user.role).has(required.scope)
    ) {
      throw new ForbiddenException();
    }
    return true;
  }
}
