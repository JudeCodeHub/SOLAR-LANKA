import { ExecutionContext, createParamDecorator } from '@nestjs/common';
import type { Request } from 'express';

import type { CompanyMembership } from './company-permission.guard.js';

/** The membership `CompanyPermissionGuard` already resolved and attached to the request. */
export const CurrentMembership = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): CompanyMembership => {
    const request = ctx
      .switchToHttp()
      .getRequest<Request & { membership: CompanyMembership }>();
    return request.membership;
  },
);
