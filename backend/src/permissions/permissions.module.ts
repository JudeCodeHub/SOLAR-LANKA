import { Module } from '@nestjs/common';

import { ActionGuard } from './action.guard.js';

@Module({
  providers: [ActionGuard],
  exports: [ActionGuard],
})
export class PermissionsModule {}
