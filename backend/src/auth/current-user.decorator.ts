import { ExecutionContext, createParamDecorator } from '@nestjs/common';
import type { Request } from 'express';

import type { AppUser } from './users.service.js';

/** The local user `RequireLocalUserGuard` already verified and attached to the request. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AppUser => {
    const request = ctx
      .switchToHttp()
      .getRequest<Request & { user: AppUser }>();
    return request.user;
  },
);
