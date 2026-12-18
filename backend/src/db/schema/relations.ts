import { relations } from 'drizzle-orm/relations';
import {
  companies,
  companyMemberships,
  appUsers,
  user,
  session,
  account,
  auditEvents,
  products,
  panels,
  inverters,
  productSources,
  mediaAssets,
  estimatorConfigVersions,
  savedEstimates,
  requestDeliveries,
  quotationRequests,
  requestDeliveryNotes,
  quotations,
  quotationLineItems,
  quotationRevisions,
  installations,
  installationMilestones,
  installationMilestoneEvents,
  installationInternalNotes,
  notifications,
  companyReviews,
  installationAssignments,
  siteVisits,
  siteVisitSlots,
  siteVisitEvents,
  siteVisitNotes,
  siteVisitEvidence,
  troubleshootingReferences,
  supportCases,
  supportCaseAttachments,
  supportCaseAssignments,
  supportCaseUpdates,
  articles,
  educationCategories,
  quotationExports,
  emailDeliveries,
  notificationPreferences,
  companyInvites,
  favourites,
} from './schema.js';

export const companyMembershipsRelations = relations(
  companyMemberships,
  ({ one }) => ({
    company: one(companies, {
      fields: [companyMemberships.companyId],
      references: [companies.id],
    }),
    appUser: one(appUsers, {
      fields: [companyMemberships.userId],
      references: [appUsers.id],
    }),
  }),
);

export const companiesRelations = relations(companies, ({ many }) => ({
  companyMemberships: many(companyMemberships),
  auditEvents: many(auditEvents),
  requestDeliveries: many(requestDeliveries),
  companyReviews: many(companyReviews),
  supportCases: many(supportCases),
  companyInvites: many(companyInvites),
  products: many(products),
}));

export const appUsersRelations = relations(appUsers, ({ many }) => ({
  companyMemberships: many(companyMemberships),
  auditEvents: many(auditEvents),
  mediaAssets: many(mediaAssets),
  savedEstimates: many(savedEstimates),
  quotationRequests: many(quotationRequests),
  requestDeliveryNotes: many(requestDeliveryNotes),
  installationMilestoneEvents: many(installationMilestoneEvents),
  installationInternalNotes: many(installationInternalNotes),
  notifications: many(notifications),
  companyReviews: many(companyReviews),
  installationAssignments_assignedBy: many(installationAssignments, {
    relationName: 'installationAssignments_assignedBy_appUsers_id',
  }),
  installationAssignments_technicianId: many(installationAssignments, {
    relationName: 'installationAssignments_technicianId_appUsers_id',
  }),
  siteVisitEvents: many(siteVisitEvents),
  siteVisits_completedBy: many(siteVisits, {
    relationName: 'siteVisits_completedBy_appUsers_id',
  }),
  siteVisits_technicianId: many(siteVisits, {
    relationName: 'siteVisits_technicianId_appUsers_id',
  }),
  siteVisits_requestedBy: many(siteVisits, {
    relationName: 'siteVisits_requestedBy_appUsers_id',
  }),
  siteVisitNotes: many(siteVisitNotes),
  siteVisitEvidences: many(siteVisitEvidence),
  troubleshootingReferences: many(troubleshootingReferences),
  supportCases: many(supportCases),
  supportCaseAssignments_assignedBy: many(supportCaseAssignments, {
    relationName: 'supportCaseAssignments_assignedBy_appUsers_id',
  }),
  supportCaseAssignments_technicianId: many(supportCaseAssignments, {
    relationName: 'supportCaseAssignments_technicianId_appUsers_id',
  }),
  supportCaseUpdates_actorId: many(supportCaseUpdates, {
    relationName: 'supportCaseUpdates_actorId_appUsers_id',
  }),
  supportCaseUpdates_subjectId: many(supportCaseUpdates, {
    relationName: 'supportCaseUpdates_subjectId_appUsers_id',
  }),
  articles_authorId: many(articles, {
    relationName: 'articles_authorId_appUsers_id',
  }),
  articles_reviewerId: many(articles, {
    relationName: 'articles_reviewerId_appUsers_id',
  }),
  quotationExports: many(quotationExports),
  emailDeliveries: many(emailDeliveries),
  notificationPreferences: many(notificationPreferences),
  companyInvites_createdBy: many(companyInvites, {
    relationName: 'companyInvites_createdBy_appUsers_id',
  }),
  companyInvites_usedBy: many(companyInvites, {
    relationName: 'companyInvites_usedBy_appUsers_id',
  }),
  favourites: many(favourites),
}));

export const auditEventsRelations = relations(auditEvents, ({ one }) => ({
  appUser: one(appUsers, {
    fields: [auditEvents.actorId],
    references: [appUsers.id],
  }),
  company: one(companies, {
    fields: [auditEvents.companyId],
    references: [companies.id],
  }),
}));

export const panelsRelations = relations(panels, ({ one }) => ({
  product: one(products, {
    fields: [panels.productId],
    references: [products.id],
  }),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  panels: many(panels),
  inverters: many(inverters),
  productSources: many(productSources),
  quotationLineItems: many(quotationLineItems),
  troubleshootingReferences: many(troubleshootingReferences),
  supportCases: many(supportCases),
  company: one(companies, {
    fields: [products.ownerCompanyId],
    references: [companies.id],
  }),
  favourites: many(favourites),
}));

export const invertersRelations = relations(inverters, ({ one }) => ({
  product: one(products, {
    fields: [inverters.productId],
    references: [products.id],
  }),
}));

export const productSourcesRelations = relations(productSources, ({ one }) => ({
  product: one(products, {
    fields: [productSources.productId],
    references: [products.id],
  }),
}));

export const mediaAssetsRelations = relations(mediaAssets, ({ one, many }) => ({
  appUser: one(appUsers, {
    fields: [mediaAssets.ownerUserId],
    references: [appUsers.id],
  }),
  siteVisitEvidences: many(siteVisitEvidence),
  supportCaseAttachments: many(supportCaseAttachments),
}));

export const savedEstimatesRelations = relations(
  savedEstimates,
  ({ one, many }) => ({
    estimatorConfigVersion: one(estimatorConfigVersions, {
      fields: [savedEstimates.configVersionId],
      references: [estimatorConfigVersions.id],
    }),
    appUser: one(appUsers, {
      fields: [savedEstimates.userId],
      references: [appUsers.id],
    }),
    quotationRequests: many(quotationRequests),
  }),
);

export const estimatorConfigVersionsRelations = relations(
  estimatorConfigVersions,
  ({ many }) => ({
    savedEstimates: many(savedEstimates),
  }),
);

export const requestDeliveriesRelations = relations(
  requestDeliveries,
  ({ one, many }) => ({
    company: one(companies, {
      fields: [requestDeliveries.companyId],
      references: [companies.id],
    }),
    quotationRequest: one(quotationRequests, {
      fields: [requestDeliveries.requestId],
      references: [quotationRequests.id],
    }),
    requestDeliveryNotes: many(requestDeliveryNotes),
    quotations: many(quotations),
  }),
);

export const quotationRequestsRelations = relations(
  quotationRequests,
  ({ one, many }) => ({
    requestDeliveries: many(requestDeliveries),
    appUser: one(appUsers, {
      fields: [quotationRequests.customerId],
      references: [appUsers.id],
    }),
    savedEstimate: one(savedEstimates, {
      fields: [quotationRequests.savedEstimateId],
      references: [savedEstimates.id],
    }),
    quotationRevisions: many(quotationRevisions),
  }),
);

export const requestDeliveryNotesRelations = relations(
  requestDeliveryNotes,
  ({ one }) => ({
    appUser: one(appUsers, {
      fields: [requestDeliveryNotes.authorId],
      references: [appUsers.id],
    }),
    requestDelivery: one(requestDeliveries, {
      fields: [requestDeliveryNotes.deliveryId],
      references: [requestDeliveries.id],
    }),
  }),
);

export const quotationsRelations = relations(quotations, ({ one, many }) => ({
  requestDelivery: one(requestDeliveries, {
    fields: [quotations.deliveryId],
    references: [requestDeliveries.id],
  }),
  quotationRevisions: many(quotationRevisions),
}));

export const quotationLineItemsRelations = relations(
  quotationLineItems,
  ({ one }) => ({
    product: one(products, {
      fields: [quotationLineItems.productId],
      references: [products.id],
    }),
    quotationRevision: one(quotationRevisions, {
      fields: [quotationLineItems.revisionId],
      references: [quotationRevisions.id],
    }),
  }),
);

export const quotationRevisionsRelations = relations(
  quotationRevisions,
  ({ one, many }) => ({
    quotationLineItems: many(quotationLineItems),
    installations: many(installations),
    quotationRequest: one(quotationRequests, {
      fields: [quotationRevisions.requestId],
      references: [quotationRequests.id],
    }),
    quotation: one(quotations, {
      fields: [quotationRevisions.quotationId],
      references: [quotations.id],
    }),
    quotationExports: many(quotationExports),
  }),
);

export const installationsRelations = relations(
  installations,
  ({ one, many }) => ({
    quotationRevision: one(quotationRevisions, {
      fields: [installations.acceptedRevisionId],
      references: [quotationRevisions.id],
    }),
    installationMilestones: many(installationMilestones),
    installationInternalNotes: many(installationInternalNotes),
    installationAssignments: many(installationAssignments),
    siteVisits: many(siteVisits),
    supportCases: many(supportCases),
  }),
);

export const installationMilestonesRelations = relations(
  installationMilestones,
  ({ one, many }) => ({
    installation: one(installations, {
      fields: [installationMilestones.installationId],
      references: [installations.id],
    }),
    installationMilestoneEvents: many(installationMilestoneEvents),
  }),
);

export const installationMilestoneEventsRelations = relations(
  installationMilestoneEvents,
  ({ one }) => ({
    appUser: one(appUsers, {
      fields: [installationMilestoneEvents.actorId],
      references: [appUsers.id],
    }),
    installationMilestone: one(installationMilestones, {
      fields: [installationMilestoneEvents.milestoneId],
      references: [installationMilestones.id],
    }),
  }),
);

export const installationInternalNotesRelations = relations(
  installationInternalNotes,
  ({ one }) => ({
    appUser: one(appUsers, {
      fields: [installationInternalNotes.actorId],
      references: [appUsers.id],
    }),
    installation: one(installations, {
      fields: [installationInternalNotes.installationId],
      references: [installations.id],
    }),
  }),
);

export const notificationsRelations = relations(notifications, ({ one }) => ({
  appUser: one(appUsers, {
    fields: [notifications.recipientId],
    references: [appUsers.id],
  }),
}));

export const companyReviewsRelations = relations(companyReviews, ({ one }) => ({
  appUser: one(appUsers, {
    fields: [companyReviews.actorId],
    references: [appUsers.id],
  }),
  company: one(companies, {
    fields: [companyReviews.companyId],
    references: [companies.id],
  }),
}));

export const installationAssignmentsRelations = relations(
  installationAssignments,
  ({ one }) => ({
    appUser_assignedBy: one(appUsers, {
      fields: [installationAssignments.assignedBy],
      references: [appUsers.id],
      relationName: 'installationAssignments_assignedBy_appUsers_id',
    }),
    installation: one(installations, {
      fields: [installationAssignments.installationId],
      references: [installations.id],
    }),
    appUser_technicianId: one(appUsers, {
      fields: [installationAssignments.technicianId],
      references: [appUsers.id],
      relationName: 'installationAssignments_technicianId_appUsers_id',
    }),
  }),
);

export const siteVisitSlotsRelations = relations(siteVisitSlots, ({ one }) => ({
  siteVisit: one(siteVisits, {
    fields: [siteVisitSlots.visitId],
    references: [siteVisits.id],
  }),
}));

export const siteVisitsRelations = relations(siteVisits, ({ one, many }) => ({
  siteVisitSlots: many(siteVisitSlots),
  siteVisitEvents: many(siteVisitEvents),
  appUser_completedBy: one(appUsers, {
    fields: [siteVisits.completedBy],
    references: [appUsers.id],
    relationName: 'siteVisits_completedBy_appUsers_id',
  }),
  appUser_technicianId: one(appUsers, {
    fields: [siteVisits.technicianId],
    references: [appUsers.id],
    relationName: 'siteVisits_technicianId_appUsers_id',
  }),
  installation: one(installations, {
    fields: [siteVisits.installationId],
    references: [installations.id],
  }),
  appUser_requestedBy: one(appUsers, {
    fields: [siteVisits.requestedBy],
    references: [appUsers.id],
    relationName: 'siteVisits_requestedBy_appUsers_id',
  }),
  siteVisitNotes: many(siteVisitNotes),
  siteVisitEvidences: many(siteVisitEvidence),
}));

export const siteVisitEventsRelations = relations(
  siteVisitEvents,
  ({ one }) => ({
    appUser: one(appUsers, {
      fields: [siteVisitEvents.actorId],
      references: [appUsers.id],
    }),
    siteVisit: one(siteVisits, {
      fields: [siteVisitEvents.visitId],
      references: [siteVisits.id],
    }),
  }),
);

export const siteVisitNotesRelations = relations(siteVisitNotes, ({ one }) => ({
  appUser: one(appUsers, {
    fields: [siteVisitNotes.actorId],
    references: [appUsers.id],
  }),
  siteVisit: one(siteVisits, {
    fields: [siteVisitNotes.visitId],
    references: [siteVisits.id],
  }),
}));

export const siteVisitEvidenceRelations = relations(
  siteVisitEvidence,
  ({ one }) => ({
    appUser: one(appUsers, {
      fields: [siteVisitEvidence.actorId],
      references: [appUsers.id],
    }),
    mediaAsset: one(mediaAssets, {
      fields: [siteVisitEvidence.assetId],
      references: [mediaAssets.id],
    }),
    siteVisit: one(siteVisits, {
      fields: [siteVisitEvidence.visitId],
      references: [siteVisits.id],
    }),
  }),
);

export const troubleshootingReferencesRelations = relations(
  troubleshootingReferences,
  ({ one }) => ({
    appUser: one(appUsers, {
      fields: [troubleshootingReferences.createdBy],
      references: [appUsers.id],
    }),
    product: one(products, {
      fields: [troubleshootingReferences.productId],
      references: [products.id],
    }),
  }),
);

export const supportCasesRelations = relations(
  supportCases,
  ({ one, many }) => ({
    company: one(companies, {
      fields: [supportCases.companyId],
      references: [companies.id],
    }),
    appUser: one(appUsers, {
      fields: [supportCases.customerId],
      references: [appUsers.id],
    }),
    installation: one(installations, {
      fields: [supportCases.installationId],
      references: [installations.id],
    }),
    product: one(products, {
      fields: [supportCases.productId],
      references: [products.id],
    }),
    supportCaseAttachments: many(supportCaseAttachments),
    supportCaseAssignments: many(supportCaseAssignments),
    supportCaseUpdates: many(supportCaseUpdates),
  }),
);

export const supportCaseAttachmentsRelations = relations(
  supportCaseAttachments,
  ({ one }) => ({
    mediaAsset: one(mediaAssets, {
      fields: [supportCaseAttachments.assetId],
      references: [mediaAssets.id],
    }),
    supportCase: one(supportCases, {
      fields: [supportCaseAttachments.caseId],
      references: [supportCases.id],
    }),
  }),
);

export const supportCaseAssignmentsRelations = relations(
  supportCaseAssignments,
  ({ one }) => ({
    appUser_assignedBy: one(appUsers, {
      fields: [supportCaseAssignments.assignedBy],
      references: [appUsers.id],
      relationName: 'supportCaseAssignments_assignedBy_appUsers_id',
    }),
    supportCase: one(supportCases, {
      fields: [supportCaseAssignments.caseId],
      references: [supportCases.id],
    }),
    appUser_technicianId: one(appUsers, {
      fields: [supportCaseAssignments.technicianId],
      references: [appUsers.id],
      relationName: 'supportCaseAssignments_technicianId_appUsers_id',
    }),
  }),
);

export const supportCaseUpdatesRelations = relations(
  supportCaseUpdates,
  ({ one }) => ({
    appUser_actorId: one(appUsers, {
      fields: [supportCaseUpdates.actorId],
      references: [appUsers.id],
      relationName: 'supportCaseUpdates_actorId_appUsers_id',
    }),
    supportCase: one(supportCases, {
      fields: [supportCaseUpdates.caseId],
      references: [supportCases.id],
    }),
    appUser_subjectId: one(appUsers, {
      fields: [supportCaseUpdates.subjectId],
      references: [appUsers.id],
      relationName: 'supportCaseUpdates_subjectId_appUsers_id',
    }),
  }),
);

export const articlesRelations = relations(articles, ({ one }) => ({
  appUser_authorId: one(appUsers, {
    fields: [articles.authorId],
    references: [appUsers.id],
    relationName: 'articles_authorId_appUsers_id',
  }),
  educationCategory: one(educationCategories, {
    fields: [articles.categoryId],
    references: [educationCategories.id],
  }),
  appUser_reviewerId: one(appUsers, {
    fields: [articles.reviewerId],
    references: [appUsers.id],
    relationName: 'articles_reviewerId_appUsers_id',
  }),
}));

export const educationCategoriesRelations = relations(
  educationCategories,
  ({ many }) => ({
    articles: many(articles),
  }),
);

export const quotationExportsRelations = relations(
  quotationExports,
  ({ one }) => ({
    appUser: one(appUsers, {
      fields: [quotationExports.requesterId],
      references: [appUsers.id],
    }),
    quotationRevision: one(quotationRevisions, {
      fields: [quotationExports.revisionId],
      references: [quotationRevisions.id],
    }),
  }),
);

export const emailDeliveriesRelations = relations(
  emailDeliveries,
  ({ one }) => ({
    appUser: one(appUsers, {
      fields: [emailDeliveries.recipientId],
      references: [appUsers.id],
    }),
  }),
);

export const notificationPreferencesRelations = relations(
  notificationPreferences,
  ({ one }) => ({
    appUser: one(appUsers, {
      fields: [notificationPreferences.userId],
      references: [appUsers.id],
    }),
  }),
);

export const companyInvitesRelations = relations(companyInvites, ({ one }) => ({
  company: one(companies, {
    fields: [companyInvites.companyId],
    references: [companies.id],
  }),
  appUser_createdBy: one(appUsers, {
    fields: [companyInvites.createdBy],
    references: [appUsers.id],
    relationName: 'companyInvites_createdBy_appUsers_id',
  }),
  appUser_usedBy: one(appUsers, {
    fields: [companyInvites.usedBy],
    references: [appUsers.id],
    relationName: 'companyInvites_usedBy_appUsers_id',
  }),
}));

export const favouritesRelations = relations(favourites, ({ one }) => ({
  product: one(products, {
    fields: [favourites.productId],
    references: [products.id],
  }),
  appUser: one(appUsers, {
    fields: [favourites.userId],
    references: [appUsers.id],
  }),
}));

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));
