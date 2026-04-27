/**
 * API VALIDATION TEST SUITE
 * Verifica que TODOS los consumos API en mobile estén correctamente alineados
 * con los endpoints del backend
 * 
 * Run: npx jest api-validation.test.ts
 */

import {
  authApi,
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

describe('API Consumption Alignment', () => {
  // AUTH API
  describe('Auth Service', () => {
    it('should have login endpoint', () => {
      expect(authApi.login).toBeDefined();
      expect(typeof authApi.login).toBe('function');
    });

    it('should have register endpoint', () => {
      expect(authApi.register).toBeDefined();
      expect(typeof authApi.register).toBe('function');
    });

    it('should have email verification endpoints', () => {
      expect(authApi.verifyEmail).toBeDefined();
      expect(authApi.verifyOrgEmail).toBeDefined();
      expect(authApi.resendVerificationCode).toBeDefined();
    });

    it('should have password reset endpoints', () => {
      expect(authApi.forgotPassword).toBeDefined();
      expect(authApi.verifyPasswordResetCode).toBeDefined();
      expect(authApi.resetPassword).toBeDefined();
    });

    it('should have context endpoints', () => {
      expect(authApi.getContext).toBeDefined();
      expect(authApi.getSession).toBeDefined();
      expect(authApi.getCurrentUser).toBeDefined();
      expect(authApi.logout).toBeDefined();
    });
  });

  // INVENTORY API
  describe('Inventory Service', () => {
    it('should have collection endpoints', () => {
      expect(inventoryApi.getMyCollections).toBeDefined();
      expect(inventoryApi.addCollectionToInventory).toBeDefined();
      expect(inventoryApi.updateUserCollection).toBeDefined();
      expect(inventoryApi.getUserCollectionById).toBeDefined();
    });

    it('should have item endpoints', () => {
      expect(inventoryApi.getMyItems).toBeDefined();
      expect(inventoryApi.addItemToInventory).toBeDefined();
      expect(inventoryApi.updateInventoryItem).toBeDefined();
      expect(inventoryApi.getCollectionItemsWithUserData).toBeDefined();
    });
  });

  // TRADING API
  describe('Trading Service', () => {
    it('should have marketplace endpoints', () => {
      expect(tradingApi.getMarketplace).toBeDefined();
      expect(tradingApi.getMyOffers).toBeDefined();
      expect(tradingApi.getMyOffersModel).toBeDefined();
      expect(tradingApi.getOffersReceived).toBeDefined();
      expect(tradingApi.getOffersReceivedModel).toBeDefined();
      expect(tradingApi.createOffer).toBeDefined();
      expect(tradingApi.respondToOffer).toBeDefined();
    });

    it('should have transaction endpoints', () => {
      expect(tradingApi.getMyTransactions).toBeDefined();
      expect(tradingApi.getMyTransactionsModel).toBeDefined();
      expect(tradingApi.getAdminTransactions).toBeDefined();
      expect(tradingApi.getAdminTransactionsModel).toBeDefined();
      expect(tradingApi.confirmTransaction).toBeDefined();
      expect(tradingApi.getTransactionById).toBeDefined();
    });

    it('should have dispute endpoints', () => {
      expect(tradingApi.getMyDisputes).toBeDefined();
      expect(tradingApi.getMyDisputesModel).toBeDefined();
      expect(tradingApi.getAdminDisputes).toBeDefined();
      expect(tradingApi.getAdminDisputesModel).toBeDefined();
      expect(tradingApi.openDispute).toBeDefined();
      expect(tradingApi.resolveDispute).toBeDefined();
    });

    it('should have wishlist endpoints', () => {
      expect(tradingApi.getMyWishlist).toBeDefined();
      expect(tradingApi.getMyWishlistEntries).toBeDefined();
      expect(tradingApi.getMyWishlistQuota).toBeDefined();
      expect(tradingApi.updateWishlistTracker).toBeDefined();
    });

    it('should have guide endpoints', () => {
      expect(tradingApi.getTransactionGuide).toBeDefined();
      expect(tradingApi.getTransactionGuideModel).toBeDefined();
      expect(tradingApi.answerTransactionGuide).toBeDefined();
      expect(tradingApi.answerTransactionGuideModel).toBeDefined();
      expect(tradingApi.listGuideMeetingPlaces).toBeDefined();
      expect(tradingApi.listGuideMeetingPlacesModel).toBeDefined();
    });

    it('should have stats endpoint', () => {
      expect(tradingApi.getMarketplaceStats).toBeDefined();
    });
  });

  // PROFILE API
  describe('Profile Service', () => {
    it('should have profile endpoints', () => {
      expect(profileApi.getProfileByAuthUserId).toBeDefined();
      expect(profileApi.updateProfile).toBeDefined();
      expect(profileApi.getAdminProfiles).toBeDefined();
    });

    it('should have reputation endpoints', () => {
      expect(profileApi.getLeaderboard).toBeDefined();
      expect(profileApi.getReputation).toBeDefined();
    });

    it('should have achievements endpoints', () => {
      expect(profileApi.getAllAchievements).toBeDefined();
      expect(profileApi.getProfileAchievements).toBeDefined();
    });

    it('should have settings endpoints', () => {
      expect(profileApi.getProfileSettings).toBeDefined();
      expect(profileApi.updateProfileSettings).toBeDefined();
      expect(profileApi.createProfileSettings).toBeDefined();
      expect(profileApi.getOrganizationSettings).toBeDefined();
    });
  });

  // WIKI API
  describe('Wiki Service', () => {
    it('should have collection endpoints', () => {
      expect(wikiApi.getCollections).toBeDefined();
      expect(wikiApi.getCollection).toBeDefined();
      expect(wikiApi.getCollectionItems).toBeDefined();
    });

    it('should have item endpoints', () => {
      expect(wikiApi.getItems).toBeDefined();
      expect(wikiApi.getItem).toBeDefined();
      expect(wikiApi.getItemVersions).toBeDefined();
      expect(wikiApi.getItemVersion).toBeDefined();
    });

    it('should have suggestion/admin endpoints', () => {
      expect(wikiApi.getAdminSuggestions).toBeDefined();
      expect(wikiApi.searchCollections).toBeDefined();
    });
  });

  // NOTIFICATIONS API
  describe('Notifications Service', () => {
    it('should have notification endpoints', () => {
      expect(notificationsApi.getNotifications).toBeDefined();
      expect(notificationsApi.getUnreadCount).toBeDefined();
      expect(notificationsApi.markAsRead).toBeDefined();
    });

    it('should have push token endpoints', () => {
      expect(notificationsApi.registerPushToken).toBeDefined();
      expect(notificationsApi.deregisterPushToken).toBeDefined();
    });
  });

  // STORAGE API
  describe('Storage Service', () => {
    it('should have upload endpoints', () => {
      expect(storageApi.getPublicUrl).toBeDefined();
      expect(storageApi.getSignedUrl).toBeDefined();
      expect(storageApi.delete).toBeDefined();
    });
  });

  // CONTENT API
  describe('Content Service', () => {
    it('should have geo/locale endpoints', () => {
      expect(contentApi.getLanguageBundle).toBeDefined();
      expect(contentApi.getCountries).toBeDefined();
      expect(contentApi.getRegions).toBeDefined();
      expect(contentApi.getCurrencyDaily).toBeDefined();
    });
  });

  // SOCIAL API
  describe('Social Service', () => {
    it('should have clan endpoints', () => {
      expect(socialApi.getClansStatus).toBeDefined();
      expect(socialApi.getMyClan).toBeDefined();
    });

    it('should have feed endpoints', () => {
      expect(socialApi.getComposedHomeFeed).toBeDefined();
    });
  });

  // SEARCH API
  describe('Search Service', () => {
    it('should have search endpoints', () => {
      expect(searchApi.search).toBeDefined();
    });
  });
});
