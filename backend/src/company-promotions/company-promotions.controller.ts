import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { Action } from '../permissions/permissions.js';
import {
  PromotionCreateSchema,
  PromotionUpdateSchema,
} from './company-promotions.schemas.js';
import type {
  PromotionCreate,
  PromotionUpdate,
} from './company-promotions.schemas.js';
import { CompanyPromotionsService } from './company-promotions.service.js';

@Controller('companies/:companyId/promotions')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.PROMOTION_MANAGE)
export class CompanyPromotionsController {
  constructor(private readonly promotions: CompanyPromotionsService) {}

  @Get()
  async listOwnPromotions(
    @Param('companyId') companyId: string,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.promotions.listOwnPromotions(companyId, pagination);
  }

  @Post()
  async createPromotion(
    @Param('companyId') companyId: string,
    @Body({ schema: PromotionCreateSchema }) body: PromotionCreate,
  ) {
    return this.promotions.createPromotion(companyId, body);
  }

  @Patch(':promotionId')
  async updatePromotion(
    @Param('companyId') companyId: string,
    @Param('promotionId') promotionId: string,
    @Body({ schema: PromotionUpdateSchema }) body: PromotionUpdate,
  ) {
    return this.promotions.updatePromotion(companyId, promotionId, body);
  }

  @Post(':promotionId/archive')
  async archivePromotion(
    @Param('companyId') companyId: string,
    @Param('promotionId') promotionId: string,
  ) {
    return this.promotions.archivePromotion(companyId, promotionId);
  }
}
