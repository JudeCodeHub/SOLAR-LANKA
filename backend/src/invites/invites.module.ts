import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { InviteAcceptController } from './invite-accept.controller.js';
import { InvitesController } from './invites.controller.js';
import { InvitesService } from './invites.service.js';
import { TeamService } from './team.service.js';

@Module({
  imports: [AuthModule, CompaniesModule],
  controllers: [InvitesController, InviteAcceptController],
  providers: [InvitesService, TeamService],
})
export class InvitesModule {}
