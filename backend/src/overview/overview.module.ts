import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { InstallationsModule } from '../installations/installations.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { QuotationsModule } from '../quotations/quotations.module.js';
import { SiteVisitsModule } from '../site-visits/site-visits.module.js';
import { OverviewController } from './overview.controller.js';
import { OverviewService } from './overview.service.js';

@Module({
  imports: [
    AuthModule,
    CompaniesModule,
    PermissionsModule,
    InstallationsModule,
    MessagesModule,
    QuotationsModule,
    SiteVisitsModule,
  ],
  controllers: [OverviewController],
  providers: [OverviewService],
})
export class OverviewModule {}
