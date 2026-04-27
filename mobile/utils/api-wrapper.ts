/**
 * API Wrapper - Centraliza inyección de actorId/userId en TODOS los consumos
 * Asegura que móbil siempre pase parámetros correctos al backend
 */

import {
  authApi,
  billingApi,
  governanceApi,
  inventoryApi,
  tradingApi,
  profileApi,
  wikiApi,
  notificationsApi,
  storageApi,
  contentApi,
  socialApi,
  searchApi,
} from '@collexionis/lib';

/**
 * Obtiene el actorId/userId del contexto de autenticación actual
 * Retorna null si no hay usuario autenticado
 */
async function getCurrentActorId(): Promise<string | null> {
  try {
    const context = await authApi.getContext();
    const actorId = String(context?.actorId || context?.personal?.actorId || context?.organization?.actorId || '').trim();
    return actorId || null;
  } catch {
    return null;
  }
}

async function getOptionalActorId(): Promise<string | undefined> {
  const actorId = await getCurrentActorId();
  return actorId || undefined;
}

async function getRequiredActorId(): Promise<string> {
  const actorId = await getCurrentActorId();
  if (!actorId) {
    throw new Error('Authenticated actorId is required for this request');
  }
  return actorId;
}

async function resolveActorIdArg(userId?: string | null): Promise<string | undefined> {
  if (typeof userId === 'string' && userId.trim()) {
    return userId;
  }
  return getOptionalActorId();
}

async function resolveRequiredActorIdArg(userId?: string | null): Promise<string> {
  if (typeof userId === 'string' && userId.trim()) {
    return userId;
  }
  return getRequiredActorId();
}

/**
 * INVENTORY API WRAPPER
 * Garantiza que userId/actorId se pasen correctamente
 */
export const wrappedInventoryApi = {
  async getMyCollections(userId?: string, page = 1, limit = 24) {
    const actorId = await resolveActorIdArg(userId);
    return inventoryApi.getMyCollections(actorId, page, limit);
  },

  async getMyItems(userId?: string, page = 1, limit = 24, options?: { userCollectionId?: string; collectionId?: string }) {
    const actorId = await resolveActorIdArg(userId);
    return inventoryApi.getMyItems(actorId, page, limit, options);
  },

  async getCollectionItemsWithUserData(userId: string | undefined, collectionId: string, userCollectionId?: string) {
    const actorId = await resolveActorIdArg(userId);
    return inventoryApi.getCollectionItemsWithUserData(actorId, collectionId, userCollectionId);
  },

  async addCollectionToInventory(data: { collectionId: string }, options?: any) {
    return inventoryApi.addCollectionToInventory(data, options);
  },

  async addItemToInventory(data: { itemId: string }, options?: any) {
    return inventoryApi.addItemToInventory(data, options);
  },

  async updateUserCollection(id: string, data: any) {
    return inventoryApi.updateUserCollection(id, data);
  },

  async updateInventoryItem(id: string, data: any) {
    return inventoryApi.updateInventoryItem(id, data);
  },

  async getUserCollectionById(id: string) {
    return inventoryApi.getUserCollectionById(id);
  },

  async removeUserCollection(id: string) {
    return inventoryApi.removeUserCollection(id);
  },

  async removeItemFromInventory(itemId: string) {
    return inventoryApi.removeItemFromInventory(itemId);
  },

  async getUserItemVersions(userItemId: string) {
    return inventoryApi.getUserItemVersions(userItemId);
  },

  async updateUserItemVersion(id: string, data: any) {
    return inventoryApi.updateUserItemVersion(id, data);
  },

  async removeUserItemVersion(id: string) {
    return inventoryApi.removeUserItemVersion(id);
  },
};

/**
 * TRADING API WRAPPER
 * Garantiza que userId/actorId se pasen correctamente
 */
export const wrappedTradingApi = {
  async getMyOffers(userId?: string, page = 1, limit = 24) {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getMyOffers(actorId, page, limit);
  },

  async getMyOffersModel(userId?: string, page = 1, limit = 24) {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getMyOffersModel(actorId, page, limit);
  },

  async getOffersReceived(userId?: string, status?: string) {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getOffersReceived(actorId, status);
  },

  async getOffersReceivedModel(userId?: string, status?: string) {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getOffersReceivedModel(actorId, status);
  },

  async getMyTransactions(userId?: string, status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED') {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getMyTransactions(actorId, status);
  },

  async getMyTransactionsModel(userId?: string, status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED') {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getMyTransactionsModel(actorId, status);
  },

  async getMyDisputes(userId?: string, status?: 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED') {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getMyDisputes(actorId, status);
  },

  async getMyDisputesModel(userId?: string, status?: 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED') {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getMyDisputesModel(actorId, status);
  },

  async getMyTransfers(userId?: string, status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED') {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getMyTransfers(actorId, status);
  },

  async getMyTransfersModel(userId?: string, status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED') {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getMyTransfersModel(actorId, status);
  },

  async getMyWishlist(userId?: string) {
    const actorId = await resolveRequiredActorIdArg(userId);
    return tradingApi.getMyWishlist(actorId);
  },

  async getMyWishlistEntries(userId?: string) {
    const actorId = await resolveRequiredActorIdArg(userId);
    return tradingApi.getMyWishlistEntries(actorId);
  },

  async getMyWishlistQuota(userId?: string) {
    const actorId = await resolveRequiredActorIdArg(userId);
    return tradingApi.getMyWishlistQuota(actorId);
  },

  async checkWishlistTarget(userId: string | undefined, targetType: string, targetId: string) {
    const actorId = await resolveRequiredActorIdArg(userId);
    return tradingApi.checkWishlistTarget(actorId, targetType as any, targetId);
  },

  async addTargetToWishlistEntry(userId: string | undefined, targetType: string, targetId: string, notes?: string) {
    const actorId = await resolveRequiredActorIdArg(userId);
    return tradingApi.addTargetToWishlistEntry(actorId, targetType as any, targetId, notes);
  },

  async updateWishlistNotes(id: string, userId: string | undefined, notes: string) {
    const actorId = await resolveRequiredActorIdArg(userId);
    return tradingApi.updateWishlistNotes(id, actorId, notes);
  },

  async updateWishlistNotesEntry(id: string, userId: string | undefined, notes: string) {
    const actorId = await resolveRequiredActorIdArg(userId);
    return tradingApi.updateWishlistNotesEntry(id, actorId, notes);
  },

  async createOffer(data: any) {
    return tradingApi.createOffer(data);
  },

  async respondToOffer(offerId: string, data: any) {
    return tradingApi.respondToOffer(offerId, data);
  },

  async getMarketplace(options?: any) {
    return tradingApi.getMarketplace(options);
  },

  async getRecommendations(options?: any) {
    return tradingApi.getRecommendations(options);
  },

  async getMarketplaceStats() {
    return tradingApi.getMarketplaceStats();
  },

  async getTransactionById(transactionId: string, userId?: string) {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getTransactionById(transactionId, actorId);
  },

  async getTransactionByIdModel(transactionId: string, userId?: string) {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.getTransactionByIdModel(transactionId, actorId);
  },

  async confirmTransaction(transactionId: string, userId?: string) {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.confirmTransaction(transactionId, actorId);
  },

  async confirmTransfer(transactionId: string, transferId: string, userId?: string) {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.confirmTransfer(transactionId, transferId, actorId);
  },

  async getTransactionGuide(transactionId: string) {
    return tradingApi.getTransactionGuide(transactionId);
  },

  async getTransactionGuideModel(transactionId: string) {
    return tradingApi.getTransactionGuideModel(transactionId);
  },

  async answerTransactionGuide(
    transactionId: string,
    stepKeyOrPayload:
      | string
      | {
          stepKey: string;
          value: string;
          payload?: Record<string, unknown>;
        },
    value?: string,
    payload?: Record<string, unknown>,
  ) {
    if (typeof stepKeyOrPayload === 'object') {
      return tradingApi.answerTransactionGuide(transactionId, stepKeyOrPayload as any);
    }
    return tradingApi.answerTransactionGuide(transactionId, { stepKey: stepKeyOrPayload as any, value: value || '', payload });
  },

  async answerTransactionGuideModel(
    transactionId: string,
    stepKeyOrPayload:
      | string
      | {
          stepKey: string;
          value: string;
          payload?: Record<string, unknown>;
        },
    value?: string,
    payload?: Record<string, unknown>,
  ) {
    if (typeof stepKeyOrPayload === 'object') {
      return tradingApi.answerTransactionGuideModel(transactionId, stepKeyOrPayload as any);
    }
    return tradingApi.answerTransactionGuideModel(transactionId, { stepKey: stepKeyOrPayload as any, value: value || '', payload });
  },

  async listGuideMeetingPlaces(city?: string, zone?: string) {
    return tradingApi.listGuideMeetingPlaces(city, zone);
  },

  async listGuideMeetingPlacesModel(city?: string, zone?: string) {
    return tradingApi.listGuideMeetingPlacesModel(city, zone);
  },

  async openDispute(transactionId: string, userId: string | undefined, reason: string) {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.openDispute(transactionId, actorId, reason);
  },

  async resolveDispute(disputeId: string, userId: string | undefined, action: string, notes?: string) {
    const actorId = await resolveActorIdArg(userId);
    return tradingApi.resolveDispute(disputeId, actorId, action as any, notes);
  },

  async updateWishlistTracker(wishlistId: string, userId: string | undefined, data: any) {
    const actorId = await resolveRequiredActorIdArg(userId);
    return tradingApi.updateWishlistTracker(wishlistId, actorId, data);
  },

  async updateWishlistTrackerEntry(wishlistId: string, userId: string | undefined, data: any) {
    const actorId = await resolveRequiredActorIdArg(userId);
    return tradingApi.updateWishlistTrackerEntry(wishlistId, actorId, data);
  },

  async removeFromWishlist(id: string, userId: string | undefined) {
    const actorId = await resolveRequiredActorIdArg(userId);
    return tradingApi.removeFromWishlist(id, actorId);
  },

  async getAdminTransactions() {
    return tradingApi.getAdminTransactions();
  },

  async getAdminTransactionsModel() {
    return tradingApi.getAdminTransactionsModel();
  },

  async getAdminDisputes(status?: string) {
    return tradingApi.getAdminDisputes(status as any);
  },

  async getAdminDisputesModel(status?: string) {
    return tradingApi.getAdminDisputesModel(status as any);
  },
};

/**
 * PROFILE API WRAPPER
 * Garantiza que userId/actorId se pasen correctamente
 */
export const wrappedProfileApi = {
  async getProfileByAuthUserId(authUserId: string) {
    return profileApi.getProfileByAuthUserId(authUserId);
  },

  async updateProfile(profileId: string, data: any) {
    return profileApi.updateProfile(profileId, data);
  },

  async getLeaderboard(limit = 100) {
    return profileApi.getLeaderboard(limit);
  },

  async getReputation(actorId: string) {
    return profileApi.getReputation(actorId);
  },

  async getAllAchievements() {
    return profileApi.getAllAchievements();
  },

  async getProfileAchievements(profileId: string) {
    return profileApi.getProfileAchievements(profileId);
  },

  async resolveActorId(authUserId: string) {
    return profileApi.resolveActorId(authUserId);
  },

  async getAdminProfiles(params: any) {
    return profileApi.getAdminProfiles(params);
  },

  async getProfileSettings(profileId: string) {
    return profileApi.getProfileSettings(profileId);
  },

  async createProfileSettings(profileId: string, data: any) {
    return profileApi.createProfileSettings(profileId, data);
  },

  async updateProfileSettings(profileId: string, data: any) {
    return profileApi.updateProfileSettings(profileId, data);
  },

  async getOrganizationSettings(organizationId: string) {
    return profileApi.getOrganizationSettings(organizationId);
  },

  async createOrganizationSettings(organizationId: string, data: any) {
    return profileApi.createOrganizationSettings(organizationId, data);
  },

  async updateOrganizationSettings(organizationId: string, data: any) {
    return profileApi.updateOrganizationSettings(organizationId, data);
  },
};

/**
 * WIKI API WRAPPER
 * Todas las lecturas - no requieren userId especial
 */
export const wrappedWikiApi = {
  async getAdminSuggestions(params: any) {
    return wikiApi.getAdminSuggestions(params);
  },

  async getCollectionTypes() {
    return wikiApi.getCollectionTypes();
  },

  async searchCollectionTypes(query: string) {
    return wikiApi.searchCollectionTypes(query);
  },

  async getCollection(collectionId: string) {
    return wikiApi.getCollection(collectionId);
  },

  async getItem(itemId: string) {
    return wikiApi.getItem(itemId);
  },

  async getItemVersion(itemVersionId: string) {
    return wikiApi.getItemVersion(itemVersionId);
  },

  async getCollections(params?: any) {
    return wikiApi.getCollections(params);
  },

  async searchCollections(query: string) {
    return wikiApi.searchCollections(query);
  },

  async updateCollection(id: string, data: any) {
    return wikiApi.updateCollection(id, data);
  },

  async searchItems(query: string) {
    return wikiApi.searchItems(query);
  },

  async suggestItem(data: any) {
    return wikiApi.suggestItem(data);
  },

  async suggestItemVersion(data: any) {
    return wikiApi.suggestItemVersion(data);
  },

  async suggestPublisher(data: any) {
    return wikiApi.suggestPublisher(data);
  },

  async suggestCollectionType(data: any) {
    return wikiApi.suggestCollectionType(data);
  },

  async getPublishers() {
    return wikiApi.getPublishers();
  },

  async searchPublishers(query: string) {
    return wikiApi.searchPublishers(query);
  },

  async searchCollectionTags(query: string, collectionTypeId?: string) {
    return wikiApi.searchCollectionTags(query, collectionTypeId);
  },

  async suggestCollectionTag(data: any) {
    return wikiApi.suggestCollectionTag(data);
  },

  async suggestCollection(data: any) {
    return wikiApi.suggestCollection(data);
  },

  async approveSuggestion(entityType: any, id: string, actorId?: string) {
    return wikiApi.approveSuggestion(entityType, id, actorId);
  },

  async rejectSuggestion(entityType: any, id: string, actorIdOrReason: string, reason?: string) {
    const actorId = reason ? actorIdOrReason : await getRequiredActorId();
    const resolvedReason = reason ?? actorIdOrReason;
    return wikiApi.rejectSuggestion(entityType, id, actorId, resolvedReason);
  },

  async recheckSuggestionSimilarity(entityType: any, id: string) {
    return wikiApi.recheckSuggestionSimilarity(entityType, id);
  },

  async deleteSuggestion(entityType: any, id: string, hard = false) {
    return wikiApi.deleteSuggestion(entityType, id, hard);
  },

  async getItems(params?: any) {
    return wikiApi.getItems(params);
  },

  async getCollectionItems(collectionId: string) {
    return wikiApi.getCollectionItems(collectionId);
  },

  async getItemVersions(params?: any) {
    return wikiApi.getItemVersions(params);
  },

  async getRecentTemplatesFeed(params?: any) {
    return wikiApi.getRecentTemplatesFeed(params);
  },
};

/**
 * NOTIFICATIONS API WRAPPER
 */
export const wrappedNotificationsApi = {
  async listMyNotifications(options?: { status?: any; page?: number; limit?: number }) {
    return notificationsApi.listMyNotifications(options);
  },

  async getNotifications(page = 1, limit = 20) {
    return notificationsApi.listMyNotifications({ page, limit });
  },

  async getUnreadCount() {
    return notificationsApi.getUnreadCount();
  },

  async markAsRead(notificationId: string) {
    return notificationsApi.markNotificationRead(notificationId);
  },

  async markNotificationRead(notificationId: string) {
    return notificationsApi.markNotificationRead(notificationId);
  },

  async archiveNotification(notificationId: string) {
    return notificationsApi.archiveNotification(notificationId);
  },

  async registerPushToken(token: string, platform: 'ios' | 'android' | 'web') {
    return notificationsApi.registerPushToken(token, platform);
  },

  async deregisterPushToken(token: string) {
    return notificationsApi.deregisterPushToken(token);
  },
};

/**
 * STORAGE API WRAPPER
 */
export const wrappedStorageApi = {
  async upload(data: any) {
    return storageApi.upload(data);
  },

  async getPublicUrl(data: any) {
    return storageApi.getPublicUrl(data);
  },

  async getSignedUrl(data: any) {
    return storageApi.getSignedUrl(data);
  },

  async delete(data: any) {
    return storageApi.delete(data);
  },
};

/**
 * Content/Geo/Locale API - No requeridos userId
 */
export const wrappedContentApi = {
  async getLanguageBundle(language: string, namespace: string) {
    return contentApi.getLanguageBundle(language, namespace);
  },

  async getCountries() {
    return contentApi.getCountries();
  },

  async getRegions(countryCode: string) {
    return contentApi.getRegions(countryCode);
  },

  async getCities(countryCode: string, stateCode: string) {
    return contentApi.getCities(countryCode, stateCode);
  },

  async getCurrencyDaily() {
    return contentApi.getCurrencyDaily();
  },
};

/**
 * SOCIAL API WRAPPER
 */
export const wrappedSocialApi = {
  async getClansStatus() {
    return socialApi.getClansStatus();
  },

  async getMyClan() {
    return socialApi.getMyClan();
  },

  async getComposedHomeFeed(params?: any) {
    return socialApi.getComposedHomeFeed(params);
  },
};

/**
 * SEARCH API WRAPPER
 */
export const wrappedSearchApi = {
  async globalSearch(query: string, limit = 50, signal?: AbortSignal, context?: string, offset = 0) {
    return searchApi.globalSearch(query, limit, signal, context, offset);
  },

  async search(query: string, limit = 50, context?: string, offset = 0) {
    return searchApi.globalSearch(query, limit, undefined, context, offset);
  },
};

export const mobileInventoryApi = wrappedInventoryApi;
export const mobileTradingApi = wrappedTradingApi;
export const mobileProfileApi = wrappedProfileApi;
export const mobileWikiApi = wrappedWikiApi;
export const mobileNotificationsApi = wrappedNotificationsApi;
export const mobileStorageApi = wrappedStorageApi;
export const mobileContentApi = wrappedContentApi;
export const mobileSocialApi = wrappedSocialApi;
export const mobileSearchApi = wrappedSearchApi;

export {
  wrappedInventoryApi as inventoryApi,
  wrappedTradingApi as tradingApi,
  wrappedProfileApi as profileApi,
  wrappedWikiApi as wikiApi,
  wrappedNotificationsApi as notificationsApi,
  wrappedStorageApi as storageApi,
  wrappedContentApi as contentApi,
  wrappedSocialApi as socialApi,
  wrappedSearchApi as searchApi,
  governanceApi,
  billingApi,
  authApi,
};
