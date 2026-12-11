import {
  Body,
  Controller,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import {
  InverterEditSchema,
  PanelEditSchema,
  ProductEditSchema,
} from './catalogue-admin.schemas.js';
import type {
  InverterEdit,
  PanelEdit,
  ProductEdit,
} from './catalogue-admin.schemas.js';
import { CatalogueAdminService } from './catalogue-admin.service.js';

/** Ported from the FastAPI backend's `app/api/routes/catalogue_admin.py`. */
@Controller('admin/products')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.PRODUCT_MANAGE, Scope.PLATFORM)
export class CatalogueAdminController {
  constructor(private readonly catalogueAdmin: CatalogueAdminService) {}

  @Patch(':productId')
  async editProduct(
    @Param('productId') productId: string,
    @Body({ schema: ProductEditSchema }) body: ProductEdit,
  ) {
    return this.catalogueAdmin.editProduct(productId, body);
  }

  @Patch(':productId/panel')
  async editPanel(
    @Param('productId') productId: string,
    @Body({ schema: PanelEditSchema }) body: PanelEdit,
  ) {
    return this.catalogueAdmin.editPanel(productId, body);
  }

  @Patch(':productId/inverter')
  async editInverter(
    @Param('productId') productId: string,
    @Body({ schema: InverterEditSchema }) body: InverterEdit,
  ) {
    return this.catalogueAdmin.editInverter(productId, body);
  }

  @Post(':productId/archive')
  async archiveProduct(@Param('productId') productId: string) {
    return this.catalogueAdmin.archiveProduct(productId);
  }
}
