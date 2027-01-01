import { SetMetadata } from '@nestjs/common';

import { Scope } from '../permissions/permissions.js';
import type { Action } from '../permissions/permissions.js';

export const COMPANY_PERMISSION_KEY = 'company_permission_action';

/** The action this route checks on the company membership; scope defaults to the company. */
export const RequireCompanyPermission = (
  action: Action,
  scope: Scope = Scope.COMPANY,
) => SetMetadata(COMPANY_PERMISSION_KEY, { action, scope });
