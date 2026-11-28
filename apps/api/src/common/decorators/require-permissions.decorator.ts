import { SetMetadata } from '@nestjs/common';
import type { Permission } from '@nanak-flow/shared';

export const PERMISSIONS_KEY = 'permissions';

/**
 * Requires every listed permission (see ROLE_PERMISSIONS in @nanak-flow/shared).
 * Enforced by PermissionsGuard (backend prompt 02). Services still check hospital
 * scope and the care relationship.
 */
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
