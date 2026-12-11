import { SetMetadata } from '@nestjs/common';

import { Scope } from '../permissions/permissions.js';
import type { Action } from '../permissions/permissions.js';

export const COMPANY_PERMISSION_KEY = 'company_permission_action';

/**
 * Binds a server-selected action+scope to this route's company membership
 * check. Most routes check `Scope.COMPANY` (the default); delivery-scoped
 * routes (company inbox, quotations) check `Scope.DELIVERY_COMPANY` instead.
 */
export const RequireCompanyPermission = (
  action: Action,
  scope: Scope = Scope.COMPANY,
) => SetMetadata(COMPANY_PERMISSION_KEY, { action, scope });
