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

/** Checks actions on the user's own records. Runs after `RequireLocalUserGuard`. */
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
