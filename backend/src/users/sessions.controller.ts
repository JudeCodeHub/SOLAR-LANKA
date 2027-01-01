import {
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  UseGuards,
} from '@nestjs/common';

import { BetterAuthVerificationService } from '../auth/better-auth-verification.service.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { SessionsService } from './sessions.service.js';

@Controller('users/me/sessions')
@UseGuards(RequireLocalUserGuard)
export class SessionsController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly verification: BetterAuthVerificationService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Headers('authorization') authorization: string) {
    return this.sessions.list(await this.verification.verify(authorization));
  }

  @Delete()
  @HttpCode(204)
  async revokeOthers(@Headers('authorization') authorization: string) {
    await this.sessions.revokeOthers(
      await this.verification.verify(authorization),
    );
  }

  @Delete(':id')
  @HttpCode(204)
  async revoke(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
  ) {
    await this.sessions.revoke(
      await this.verification.verify(authorization),
      id,
    );
  }
}
