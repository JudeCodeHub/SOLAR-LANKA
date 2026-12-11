import { SetMetadata } from '@nestjs/common';

import type { Action, Scope } from './permissions.js';

export const REQUIRE_ACTION_KEY = 'require_action';

/** Binds a server-selected action+scope to this route's current-user role check. */
export const RequireAction = (action: Action, scope: Scope) =>
  SetMetadata(REQUIRE_ACTION_KEY, { action, scope });
