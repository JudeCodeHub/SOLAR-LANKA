import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';

import type { BetterAuthInstance } from './better-auth.js';
import { BETTER_AUTH } from './better-auth.tokens.js';
import type { VerifiedIdentity } from './verified-identity.js';

/** Verifies a bearer token against Better Auth's own session store. */
@Injectable()
export class BetterAuthVerificationService {
  constructor(
    @Inject(BETTER_AUTH) private readonly auth: BetterAuthInstance,
  ) {}

  async verify(
    authorizationHeader: string | undefined,
  ): Promise<VerifiedIdentity> {
    if (!authorizationHeader) throw new UnauthorizedException();

    const result = await this.auth.api.getSession({
      headers: fromNodeHeaders({ authorization: authorizationHeader }),
    });
    if (!result) throw new UnauthorizedException();

    return { subject: result.user.id, sessionId: result.session.id };
  }
}
