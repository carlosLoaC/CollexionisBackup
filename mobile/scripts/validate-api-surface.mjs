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

const checks = [
  ['authApi.login', authApi.login],
  ['authApi.register', authApi.register],
  ['authApi.verifyEmail', authApi.verifyEmail],
  ['authApi.verifyOrgEmail', authApi.verifyOrgEmail],
  ['authApi.resendVerificationCode', authApi.resendVerificationCode],
  ['authApi.forgotPassword', authApi.forgotPassword],
  ['authApi.verifyPasswordResetCode', authApi.verifyPasswordResetCode],
  ['authApi.resetPassword', authApi.resetPassword],
  ['authApi.getContext', authApi.getContext],
  ['authApi.getSession', authApi.getSession],
  ['authApi.getCurrentUser', authApi.getCurrentUser],
  ['authApi.logout', authApi.logout],

  ['inventoryApi.getMyCollections', inventoryApi.getMyCollections],
  ['inventoryApi.addCollectionToInventory', inventoryApi.addCollectionToInventory],
  ['inventoryApi.updateUserCollection', inventoryApi.updateUserCollection],
  ['inventoryApi.getUserCollectionById', inventoryApi.getUserCollectionById],
  ['inventoryApi.getMyItems', inventoryApi.getMyItems],
  ['inventoryApi.addItemToInventory', inventoryApi.addItemToInventory],
  ['inventoryApi.updateInventoryItem', inventoryApi.updateInventoryItem],
  ['inventoryApi.getCollectionItemsWithUserData', inventoryApi.getCollectionItemsWithUserData],

  ['tradingApi.getMarketplace', tradingApi.getMarketplace],
  ['tradingApi.getMyOffers', tradingApi.getMyOffers],
  ['tradingApi.getMyOffersModel', tradingApi.getMyOffersModel],
  ['tradingApi.getOffersReceived', tradingApi.getOffersReceived],
  ['tradingApi.getOffersReceivedModel', tradingApi.getOffersReceivedModel],
  ['tradingApi.createOffer', tradingApi.createOffer],
  ['tradingApi.respondToOffer', tradingApi.respondToOffer],
  ['tradingApi.getMyTransactions', tradingApi.getMyTransactions],
  ['tradingApi.getMyTransactionsModel', tradingApi.getMyTransactionsModel],
  ['tradingApi.getAdminTransactions', tradingApi.getAdminTransactions],
  ['tradingApi.getAdminTransactionsModel', tradingApi.getAdminTransactionsModel],
  ['tradingApi.confirmTransaction', tradingApi.confirmTransaction],
  ['tradingApi.getTransactionById', tradingApi.getTransactionById],
  ['tradingApi.getMyDisputes', tradingApi.getMyDisputes],
  ['tradingApi.getMyDisputesModel', tradingApi.getMyDisputesModel],
  ['tradingApi.getAdminDisputes', tradingApi.getAdminDisputes],
  ['tradingApi.getAdminDisputesModel', tradingApi.getAdminDisputesModel],
  ['tradingApi.openDispute', tradingApi.openDispute],
  ['tradingApi.resolveDispute', tradingApi.resolveDispute],
  ['tradingApi.getMyWishlist', tradingApi.getMyWishlist],
  ['tradingApi.getMyWishlistEntries', tradingApi.getMyWishlistEntries],
  ['tradingApi.getMyWishlistQuota', tradingApi.getMyWishlistQuota],
  ['tradingApi.updateWishlistTracker', tradingApi.updateWishlistTracker],
  ['tradingApi.getTransactionGuide', tradingApi.getTransactionGuide],
  ['tradingApi.getTransactionGuideModel', tradingApi.getTransactionGuideModel],
  ['tradingApi.answerTransactionGuide', tradingApi.answerTransactionGuide],
  ['tradingApi.answerTransactionGuideModel', tradingApi.answerTransactionGuideModel],
  ['tradingApi.listGuideMeetingPlaces', tradingApi.listGuideMeetingPlaces],
  ['tradingApi.listGuideMeetingPlacesModel', tradingApi.listGuideMeetingPlacesModel],
  ['tradingApi.getMarketplaceStats', tradingApi.getMarketplaceStats],

  ['profileApi.getProfileByAuthUserId', profileApi.getProfileByAuthUserId],
  ['profileApi.updateProfile', profileApi.updateProfile],
  ['profileApi.getAdminProfiles', profileApi.getAdminProfiles],
  ['profileApi.getLeaderboard', profileApi.getLeaderboard],
  ['profileApi.getReputation', profileApi.getReputation],
  ['profileApi.getAllAchievements', profileApi.getAllAchievements],
  ['profileApi.getProfileAchievements', profileApi.getProfileAchievements],
  ['profileApi.getProfileSettings', profileApi.getProfileSettings],
  ['profileApi.updateProfileSettings', profileApi.updateProfileSettings],
  ['profileApi.createProfileSettings', profileApi.createProfileSettings],
  ['profileApi.getOrganizationSettings', profileApi.getOrganizationSettings],

  ['wikiApi.getCollections', wikiApi.getCollections],
  ['wikiApi.getCollection', wikiApi.getCollection],
  ['wikiApi.getCollectionItems', wikiApi.getCollectionItems],
  ['wikiApi.getItems', wikiApi.getItems],
  ['wikiApi.getItem', wikiApi.getItem],
  ['wikiApi.getItemVersions', wikiApi.getItemVersions],
  ['wikiApi.getItemVersion', wikiApi.getItemVersion],
  ['wikiApi.getAdminSuggestions', wikiApi.getAdminSuggestions],
  ['wikiApi.searchCollections', wikiApi.searchCollections],

  ['notificationsApi.listMyNotifications', notificationsApi.listMyNotifications],
  ['notificationsApi.getUnreadCount', notificationsApi.getUnreadCount],
  ['notificationsApi.markNotificationRead', notificationsApi.markNotificationRead],
  ['notificationsApi.registerPushToken', notificationsApi.registerPushToken],
  ['notificationsApi.deregisterPushToken', notificationsApi.deregisterPushToken],

  ['storageApi.getPublicUrl', storageApi.getPublicUrl],
  ['storageApi.getSignedUrl', storageApi.getSignedUrl],
  ['storageApi.delete', storageApi.delete],

  ['contentApi.getLanguageBundle', contentApi.getLanguageBundle],
  ['contentApi.getCountries', contentApi.getCountries],
  ['contentApi.getRegions', contentApi.getRegions],
  ['contentApi.getCurrencyDaily', contentApi.getCurrencyDaily],

  ['socialApi.getClansStatus', socialApi.getClansStatus],
  ['socialApi.getMyClan', socialApi.getMyClan],
  ['socialApi.getComposedHomeFeed', socialApi.getComposedHomeFeed],

  ['searchApi.globalSearch', searchApi.globalSearch],
];

const failed = checks.filter(([, value]) => typeof value !== 'function');

if (failed.length > 0) {
  console.error('API surface validation failed. Missing or invalid functions:');
  for (const [name] of failed) {
    console.error(` - ${name}`);
  }
  process.exitCode = 1;
} else {
  console.log(`API surface validation passed (${checks.length} checks).`);
}
