/**
 * Explicit role/action policy, ported from the original FastAPI backend's
 * `app/core/permissions.py`. Unknown actions and roles have no grants.
 */

export enum Role {
  VISITOR = 'visitor',
  CUSTOMER = 'customer',
  COMPANY_ADMIN = 'company_admin',
  SALES = 'sales',
  TECHNICIAN = 'technician',
  PLATFORM_ADMIN = 'platform_admin',
}

export enum Scope {
  SELF = 'self',
  OWNER = 'owner',
  COMPANY = 'company',
  DELIVERY_COMPANY = 'delivery_company',
  ASSIGNED_JOB = 'assigned_job',
  OWNER_PARENT = 'owner_parent',
  COMPANY_PARENT = 'company_parent',
  ASSIGNED_PARENT = 'assigned_parent',
  PLATFORM = 'platform',
}

export enum Action {
  ACCOUNT_READ = 'account.read',
  ACCOUNT_UPDATE = 'account.update',
  COMPANY_CREATE = 'company.create',
  COMPANY_READ_PRIVATE = 'company.read_private',
  COMPANY_UPDATE = 'company.update',
  COMPANY_SUBMIT = 'company.submit',
  COMPANY_REVIEW = 'company.review',
  MEMBERSHIP_MANAGE = 'membership.manage',
  PRODUCT_MANAGE = 'product.manage',
  PRODUCT_LISTING_MANAGE = 'product_listing.manage',
  PROMOTION_MANAGE = 'promotion.manage',
  PRODUCT_DOCUMENT_MANAGE = 'product_document.manage',
  FAVOURITE_MANAGE = 'favourite.manage',
  ESTIMATE_SAVE = 'estimate.save',
  ESTIMATE_READ = 'estimate.read',
  CALCULATION_CONFIG_MANAGE = 'calculation_config.manage',
  CALCULATION_CONFIG_PUBLISH = 'calculation_config.publish',
  REQUEST_CREATE = 'request.create',
  REQUEST_READ = 'request.read',
  REQUEST_WITHDRAW = 'request.withdraw',
  DELIVERY_READ = 'delivery.read',
  DELIVERY_UPDATE = 'delivery.update',
  COMPANY_NOTE_READ = 'company_note.read',
  COMPANY_NOTE_WRITE = 'company_note.write',
  QUOTATION_READ = 'quotation.read',
  QUOTATION_DRAFT = 'quotation.draft',
  QUOTATION_SEND = 'quotation.send',
  QUOTATION_REVISE = 'quotation.revise',
  QUOTATION_WITHDRAW = 'quotation.withdraw',
  QUOTATION_PAYMENT = 'quotation.payment',
  QUOTATION_COMPARE = 'quotation.compare',
  QUOTATION_ACCEPT = 'quotation.accept',
  QUOTATION_DECLINE = 'quotation.decline',
  INSTALLATION_READ = 'installation.read',
  INSTALLATION_UPDATE = 'installation.update',
  INSTALLATION_ASSIGN = 'installation.assign',
  INSTALLATION_INTERNAL_NOTE = 'installation.internal_note',
  ATTACHMENT_UPLOAD = 'attachment.upload',
  ATTACHMENT_DOWNLOAD = 'attachment.download',
  NOTIFICATION_READ = 'notification.read',
  NOTIFICATION_MARK_READ = 'notification.mark_read',
  USER_STATUS_MANAGE = 'user_status.manage',
  PLATFORM_ACTIVITY_READ = 'platform_activity.read',
  AUDIT_READ = 'audit.read',
  CONTENT_MANAGE = 'content.manage',
}

export interface Grant {
  role: Role;
  scope: Scope;
}

const grant = (role: Role, scope: Scope): Grant => ({ role, scope });

const ALL_ROLES = Object.values(Role) as Role[];

const SELF_ACCESS: readonly Grant[] = ALL_ROLES.filter(
  (role) => role !== Role.VISITOR,
).map((role) => grant(role, Scope.SELF));
const CUSTOMER_OWNER: readonly Grant[] = [grant(Role.CUSTOMER, Scope.OWNER)];
const COMPANY_STAFF: readonly Grant[] = [
  grant(Role.COMPANY_ADMIN, Scope.COMPANY),
  grant(Role.SALES, Scope.COMPANY),
];
const DELIVERY_STAFF: readonly Grant[] = [
  grant(Role.COMPANY_ADMIN, Scope.DELIVERY_COMPANY),
  grant(Role.SALES, Scope.DELIVERY_COMPANY),
];
const PLATFORM_ADMIN: readonly Grant[] = [
  grant(Role.PLATFORM_ADMIN, Scope.PLATFORM),
];
const FILE_ACCESS: readonly Grant[] = [
  grant(Role.CUSTOMER, Scope.OWNER_PARENT),
  grant(Role.COMPANY_ADMIN, Scope.COMPANY_PARENT),
  grant(Role.SALES, Scope.COMPANY_PARENT),
  grant(Role.TECHNICIAN, Scope.ASSIGNED_PARENT),
];

// Company creation is controlled onboarding; it never grants public users staff roles.
export const PERMISSION_MATRIX: Readonly<Record<Action, readonly Grant[]>> = {
  [Action.ACCOUNT_READ]: SELF_ACCESS,
  [Action.ACCOUNT_UPDATE]: SELF_ACCESS,
  [Action.COMPANY_CREATE]: PLATFORM_ADMIN,
  [Action.COMPANY_READ_PRIVATE]: [...COMPANY_STAFF, ...PLATFORM_ADMIN],
  [Action.COMPANY_UPDATE]: COMPANY_STAFF,
  [Action.COMPANY_SUBMIT]: COMPANY_STAFF,
  [Action.COMPANY_REVIEW]: PLATFORM_ADMIN,
  [Action.MEMBERSHIP_MANAGE]: [grant(Role.COMPANY_ADMIN, Scope.COMPANY)],
  [Action.PRODUCT_MANAGE]: PLATFORM_ADMIN,
  [Action.PRODUCT_LISTING_MANAGE]: COMPANY_STAFF,
  [Action.PROMOTION_MANAGE]: COMPANY_STAFF,
  [Action.PRODUCT_DOCUMENT_MANAGE]: PLATFORM_ADMIN,
  [Action.FAVOURITE_MANAGE]: CUSTOMER_OWNER,
  [Action.ESTIMATE_SAVE]: CUSTOMER_OWNER,
  [Action.ESTIMATE_READ]: CUSTOMER_OWNER,
  [Action.CALCULATION_CONFIG_MANAGE]: PLATFORM_ADMIN,
  [Action.CALCULATION_CONFIG_PUBLISH]: PLATFORM_ADMIN,
  [Action.REQUEST_CREATE]: CUSTOMER_OWNER,
  [Action.REQUEST_READ]: CUSTOMER_OWNER,
  [Action.REQUEST_WITHDRAW]: CUSTOMER_OWNER,
  [Action.DELIVERY_READ]: DELIVERY_STAFF,
  [Action.DELIVERY_UPDATE]: DELIVERY_STAFF,
  [Action.COMPANY_NOTE_READ]: DELIVERY_STAFF,
  [Action.COMPANY_NOTE_WRITE]: DELIVERY_STAFF,
  [Action.QUOTATION_READ]: [...CUSTOMER_OWNER, ...DELIVERY_STAFF],
  [Action.QUOTATION_DRAFT]: DELIVERY_STAFF,
  [Action.QUOTATION_SEND]: DELIVERY_STAFF,
  [Action.QUOTATION_REVISE]: DELIVERY_STAFF,
  [Action.QUOTATION_WITHDRAW]: DELIVERY_STAFF,
  [Action.QUOTATION_PAYMENT]: DELIVERY_STAFF,
  [Action.QUOTATION_COMPARE]: CUSTOMER_OWNER,
  [Action.QUOTATION_ACCEPT]: CUSTOMER_OWNER,
  [Action.QUOTATION_DECLINE]: CUSTOMER_OWNER,
  [Action.INSTALLATION_READ]: [
    ...CUSTOMER_OWNER,
    ...COMPANY_STAFF,
    grant(Role.TECHNICIAN, Scope.ASSIGNED_JOB),
  ],
  [Action.INSTALLATION_UPDATE]: [
    ...COMPANY_STAFF,
    grant(Role.TECHNICIAN, Scope.ASSIGNED_JOB),
  ],
  [Action.INSTALLATION_ASSIGN]: COMPANY_STAFF,
  [Action.INSTALLATION_INTERNAL_NOTE]: [
    ...COMPANY_STAFF,
    grant(Role.TECHNICIAN, Scope.ASSIGNED_JOB),
  ],
  [Action.ATTACHMENT_UPLOAD]: FILE_ACCESS,
  [Action.ATTACHMENT_DOWNLOAD]: FILE_ACCESS,
  [Action.NOTIFICATION_READ]: SELF_ACCESS,
  [Action.NOTIFICATION_MARK_READ]: SELF_ACCESS,
  [Action.USER_STATUS_MANAGE]: PLATFORM_ADMIN,
  [Action.CONTENT_MANAGE]: PLATFORM_ADMIN,
  [Action.PLATFORM_ACTIVITY_READ]: PLATFORM_ADMIN,
  [Action.AUDIT_READ]: PLATFORM_ADMIN,
};

/** Returns scopes that still need verification, not permission to access a record. */
export function requiredScopes(
  action: Action,
  role: Role | string,
): ReadonlySet<Scope> {
  const grants = PERMISSION_MATRIX[action] ?? [];
  return new Set(grants.filter((g) => g.role === role).map((g) => g.scope));
}
