import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
  ProductCreateSchema,
  ProductListingUpdateSchema,
} from './company-products.schemas.js';
import type {
  ProductCreate,
  ProductListingUpdate,
} from './company-products.schemas.js';
import { CompanyProductsService } from './company-products.service.js';

/** Ported from the FastAPI backend's `app/api/routes/company_products.py`. */
@Controller('companies/:companyId/products')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.PRODUCT_LISTING_MANAGE)
export class CompanyProductsController {
  constructor(private readonly companyProducts: CompanyProductsService) {}

  @Get()
  async listOwnProducts(
    @Param('companyId') companyId: string,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.companyProducts.listOwnProducts(companyId, pagination);
  }

  @Get(':productId')
  async getOwnProduct(
    @Param('companyId') companyId: string,
    @Param('productId') productId: string,
  ) {
    return this.companyProducts.getOwnProduct(companyId, productId);
  }

  @Post()
  async createProduct(
    @Param('companyId') companyId: string,
    @Body({ schema: ProductCreateSchema }) body: ProductCreate,
  ) {
    return this.companyProducts.createProduct(companyId, body);
  }

  @Patch(':productId')
  async updateProduct(
    @Param('companyId') companyId: string,
    @Param('productId') productId: string,
    @Body({ schema: ProductListingUpdateSchema }) body: ProductListingUpdate,
  ) {
    return this.companyProducts.updateProduct(companyId, productId, body);
  }

  @Delete(':productId')
  @HttpCode(204)
  async deleteProduct(
    @Param('companyId') companyId: string,
    @Param('productId') productId: string,
  ) {
    await this.companyProducts.deleteProduct(companyId, productId);
  }

  @Post(':productId/archive')
  async archiveProduct(
    @Param('companyId') companyId: string,
    @Param('productId') productId: string,
  ) {
    return this.companyProducts.archiveProduct(companyId, productId);
  }
}
