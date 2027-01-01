import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { CompanyInboxController } from './company-inbox.controller.js';
import { CompanyInboxService } from './company-inbox.service.js';
import { CompanyPaymentsService } from './company-payments.service.js';
import { CompanyQuotationsController } from './company-quotations.controller.js';
import { CompanyQuotationsListController } from './company-quotations-list.controller.js';
import { CompanyQuotationsService } from './company-quotations.service.js';
import { CustomerQuotationsController } from './customer-quotations.controller.js';
import { CustomerQuotationsService } from './customer-quotations.service.js';
import { QuotationDefaultsController } from './quotation-defaults.controller.js';
import { QuotationDefaultsService } from './quotation-defaults.service.js';
import { RepairChargesController } from './repair-charges.controller.js';
import { RepairChargesService } from './repair-charges.service.js';

@Module({
  imports: [AuthModule, CompaniesModule, PermissionsModule],
  controllers: [
    CompanyInboxController,
    CompanyQuotationsController,
    CompanyQuotationsListController,
    CustomerQuotationsController,
    QuotationDefaultsController,
    RepairChargesController,
  ],
  providers: [
    CompanyInboxService,
    CompanyPaymentsService,
    CompanyQuotationsService,
    CustomerQuotationsService,
    QuotationDefaultsService,
    RepairChargesService,
  ],
  exports: [
    CompanyInboxService,
    CompanyQuotationsService,
    RepairChargesService,
  ],
})
export class QuotationsModule {}
