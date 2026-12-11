import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { FavouritesService } from './favourites.service.js';

@Controller('users/me/favourites')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.FAVOURITE_MANAGE, Scope.OWNER)
export class FavouritesController {
  constructor(private readonly favourites: FavouritesService) {}

  @Get('ids')
  @Header('Cache-Control', 'no-store')
  async listFavouriteIds(@CurrentUser() user: AppUser) {
    return this.favourites.listFavouriteIds(user.id);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async listFavourites(
    @CurrentUser() user: AppUser,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.favourites.listFavourites(user.id, pagination);
  }

  @Put(':productId')
  @HttpCode(204)
  async addFavourite(
    @Param('productId') productId: string,
    @CurrentUser() user: AppUser,
  ) {
    await this.favourites.addFavourite(user.id, productId);
  }

  @Delete(':productId')
  @HttpCode(204)
  async removeFavourite(
    @Param('productId') productId: string,
    @CurrentUser() user: AppUser,
  ) {
    await this.favourites.removeFavourite(user.id, productId);
  }
}
