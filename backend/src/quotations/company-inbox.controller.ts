import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { Action, Scope } from '../permissions/permissions.js';
import { CompanyInboxService } from './company-inbox.service.js';
import {
  CompanyNoteCreateSchema,
  DeliveryProgressUpdateSchema,
  DraftTermsInputSchema,
} from './quotation-edit.schemas.js';
import type {
  CompanyNoteCreate,
  DeliveryProgressUpdate,
  DraftTermsInput,
} from './quotation-edit.schemas.js';

/** Ported from the FastAPI backend's `app/api/routes/company_inbox.py`. */
@Controller('companies/:companyId/request-deliveries')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class CompanyInboxController {
  constructor(private readonly inbox: CompanyInboxService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.DELIVERY_READ, Scope.DELIVERY_COMPANY)
  async companyInbox(
    @CurrentMembership() membership: CompanyMembership,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.inbox.companyInbox(membership.companyId, pagination);
  }

  @Get(':deliveryId')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.DELIVERY_READ, Scope.DELIVERY_COMPANY)
  async companyDeliveryDetail(
    @Param('deliveryId') deliveryId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.inbox.companyDeliveryDetail(membership.companyId, deliveryId);
  }

  @Post(':deliveryId/quotations')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_DRAFT, Scope.DELIVERY_COMPANY)
  async createQuotationDraft(
    @Param('deliveryId') deliveryId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.inbox.createQuotationDraft(membership.companyId, deliveryId);
  }

  @Get(':deliveryId/quotations/current')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_READ, Scope.DELIVERY_COMPANY)
  async currentDeliveryQuotation(
    @Param('deliveryId') deliveryId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.inbox.currentDeliveryQuotation(
      membership.companyId,
      deliveryId,
    );
  }

  @Put(':deliveryId/quotations/:quotationId/draft')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_DRAFT, Scope.DELIVERY_COMPANY)
  async editQuotationDraft(
    @Param('deliveryId') deliveryId: string,
    @Param('quotationId') quotationId: string,
    @Body({ schema: DraftTermsInputSchema }) body: DraftTermsInput,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.inbox.editQuotationDraft(
      membership.companyId,
      deliveryId,
      quotationId,
      body,
    );
  }

  @Post(':deliveryId/quotations/:quotationId/send')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_SEND, Scope.DELIVERY_COMPANY)
  async sendQuotation(
    @Param('deliveryId') deliveryId: string,
    @Param('quotationId') quotationId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.inbox.sendQuotation(
      membership.companyId,
      deliveryId,
      quotationId,
    );
  }

  @Post(':deliveryId/close')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.DELIVERY_UPDATE, Scope.DELIVERY_COMPANY)
  async closeDelivery(
    @Param('deliveryId') deliveryId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.inbox.closeDelivery(membership.companyId, deliveryId);
  }

  @Patch(':deliveryId/progress')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.DELIVERY_UPDATE, Scope.DELIVERY_COMPANY)
  async updateDeliveryProgress(
    @Param('deliveryId') deliveryId: string,
    @Body({ schema: DeliveryProgressUpdateSchema })
    body: DeliveryProgressUpdate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.inbox.updateDeliveryProgress(
      membership.companyId,
      deliveryId,
      body.status,
    );
  }

  @Get(':deliveryId/notes')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.COMPANY_NOTE_READ, Scope.DELIVERY_COMPANY)
  async listDeliveryNotes(
    @Param('deliveryId') deliveryId: string,
    @CurrentMembership() membership: CompanyMembership,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.inbox.listDeliveryNotes(
      membership.companyId,
      deliveryId,
      pagination,
    );
  }

  @Post(':deliveryId/notes')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.COMPANY_NOTE_WRITE, Scope.DELIVERY_COMPANY)
  async addDeliveryNote(
    @Param('deliveryId') deliveryId: string,
    @Body({ schema: CompanyNoteCreateSchema }) body: CompanyNoteCreate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.inbox.addDeliveryNote(
      membership.companyId,
      deliveryId,
      membership.userId,
      body,
    );
  }
}
