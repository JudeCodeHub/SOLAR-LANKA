import { createClerkClient } from '@clerk/backend';
import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  CLERK_MAX_CLOCK_SKEW_MS,
  CLERK_REQUIRED_CLAIMS,
} from './clerk-policy.js';
import type { VerifiedIdentity } from './verified-identity.js';

/**
 * Bearer-only Clerk verification, ported from the FastAPI backend's
 * `app/core/auth.py::require_identity`. Only ever returns identity from
 * verified claims; a submitted user id is never trusted.
 */
@Injectable()
export class ClerkVerificationService {
  constructor(private readonly config: ConfigService) {}

  async verify(
    authorizationHeader: string | undefined,
  ): Promise<VerifiedIdentity> {
    const parts = authorizationHeader?.split(' ') ?? [];
    if (parts.length !== 2 || parts[0]?.toLowerCase() !== 'bearer') {
      throw new UnauthorizedException();
    }
    const token = parts[1]!;

    const issuer = this.config.get<string>('SOLAR_CLERK_ISSUER');
    const authorizedParties = this.parseAuthorizedParties();
    const jwtKey = this.config.get<string>('SOLAR_CLERK_JWT_KEY');
    const secretKey = this.config.get<string>('SOLAR_CLERK_SECRET_KEY');
    if (
      !issuer ||
      authorizedParties.length === 0 ||
      authorizedParties.includes('*') ||
      !(jwtKey || secretKey)
    ) {
      throw new ServiceUnavailableException();
    }

    const clerkClient = createClerkClient({ secretKey, jwtKey });
    const request = new Request('https://solarlanka.internal/', {
      headers: { authorization: `Bearer ${token}` },
    });

    let state: Awaited<ReturnType<typeof clerkClient.authenticateRequest>>;
    try {
      state = await clerkClient.authenticateRequest(request, {
        acceptsToken: 'session_token',
        authorizedParties,
        audience: this.config.get<string>('SOLAR_CLERK_AUDIENCE'),
        clockSkewInMs: CLERK_MAX_CLOCK_SKEW_MS,
        jwtKey,
        secretKey,
      });
    } catch {
      // SDK/network errors must fail closed without exposing tokens or configuration.
      throw new UnauthorizedException();
    }

    const claims: Record<string, unknown> | null = state.isAuthenticated
      ? (state.toAuth().sessionClaims as Record<string, unknown>)
      : null;
    if (
      !claims ||
      CLERK_REQUIRED_CLAIMS.some((key) => !(key in claims)) ||
      claims.iss !== issuer ||
      !authorizedParties.includes(claims.azp as string) ||
      !['sub', 'sid'].every(
        (k) => typeof claims[k] === 'string' && (claims[k] as string).trim(),
      ) ||
      !['exp', 'nbf', 'iat'].every(
        (k) => typeof claims[k] === 'number' && Number.isFinite(claims[k]),
      )
    ) {
      throw new UnauthorizedException();
    }
    return { subject: claims.sub as string, sessionId: claims.sid as string };
  }

  /** Matches the Python backend's Pydantic settings, which parse this env var as a JSON array. */
  private parseAuthorizedParties(): string[] {
    const raw = this.config.get<string>('SOLAR_CLERK_AUTHORIZED_PARTIES');
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) &&
        parsed.every((party) => typeof party === 'string')
        ? parsed
        : [];
    } catch {
      return [];
    }
  }
}
