import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { AdminActivityModule } from './admin-activity/admin-activity.module.js';
import { AdminUsersModule } from './admin-users/admin-users.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CatalogueModule } from './catalogue/catalogue.module.js';
import { CompaniesModule } from './companies/companies.module.js';
import { CompanyProductsModule } from './company-products/company-products.module.js';
import { CompanyPromotionsModule } from './company-promotions/company-promotions.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EducationModule } from './education/education.module.js';
import { EstimatorModule } from './estimator/estimator.module.js';
import { FavouritesModule } from './favourites/favourites.module.js';
import { HealthModule } from './health/health.module.js';
import { InstallationsModule } from './installations/installations.module.js';
import { MessagesModule } from './messages/messages.module.js';
import { MediaUploadsModule } from './media-uploads/media-uploads.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { SiteVisitsModule } from './site-visits/site-visits.module.js';
import { TechniciansModule } from './technicians/technicians.module.js';
import { TroubleshootingModule } from './troubleshooting/troubleshooting.module.js';
import { InvitesModule } from './invites/invites.module.js';
import { MembershipsModule } from './memberships/memberships.module.js';
import { QuotationRequestsModule } from './quotation-requests/quotation-requests.module.js';
import { QuotationsModule } from './quotations/quotations.module.js';
import { UsersModule } from './users/users.module.js';
import { WorkflowsModule } from './workflows/workflows.module.js';
import { QuotationExportsModule } from './quotation-exports/quotation-exports.module.js';
import { OverviewModule } from './overview/overview.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    AuthModule,
    CatalogueModule,
    UsersModule,
    CompaniesModule,
    CompanyProductsModule,
    CompanyPromotionsModule,
    MembershipsModule,
    InvitesModule,
    FavouritesModule,
    EstimatorModule,
    QuotationRequestsModule,
    QuotationsModule,
    InstallationsModule,
    TechniciansModule,
    SiteVisitsModule,
    OverviewModule,
    MessagesModule,
    TroubleshootingModule,
    EducationModule,
    NotificationsModule,
    MediaUploadsModule,
    AuditModule,
    AdminUsersModule,
    AdminActivityModule,
    HealthModule,
    WorkflowsModule,
    QuotationExportsModule,
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
