# Trading Client Contract Alignment - 2026-04-15

## Decision

`trading` now follows the same shared boundary pattern already used by `inventory`:

- PascalCase transport contracts live in `lib/src/contracts/trading.contracts.ts`.
- Canonical camelCase UI models live in `lib/src/models/trading.models.ts`.
- Inbound compatibility and normalization are centralized in `lib/src/adapters/trading.adapter.ts`.
- New canonical client methods live in `lib/src/api/trading.api.ts`.

This change was introduced to remove consumer-side mixed-shape handling in mobile/web screens and to make trading flows auditable, typed, and reusable.

## Scope

Affected shared boundary:

- `lib/src/contracts/trading.contracts.ts`
- `lib/src/models/trading.models.ts`
- `lib/src/adapters/trading.adapter.ts`
- `lib/src/api/trading.api.ts`

First-wave migrated consumers:

- `mobile/components/inspectors/Collection.inspector.tsx`
- `mobile/components/inspectors/Item.inspector.tsx`
- `mobile/components/inspectors/MyCollection.inspector.tsx`
- `mobile/app/(tabs)/Wishlist.tsx`
- `mobile/app/(tabs)/Customers.tsx`
- `mobile/app/(tabs)/[transactionId].tsx`
- `web/src/app/Collector/Transactions/page.tsx`
- `web/src/app/System/Transactions/page.tsx`

## Canonical Rule

- Raw transport casing drift is no longer handled inside screens/components.
- Consumers using the new trading model methods must read camelCase only.
- Any remaining PascalCase access in product consumers should be migrated to the new shared model methods instead of adding local fallbacks.

## New Canonical Methods

- `getMyOffersModel`
- `getOffersReceivedModel`
- `getMyTransactionsModel`
- `getAdminTransactionsModel`
- `getTransactionByIdModel`
- `getMyTransfersModel`
- `getMyDisputesModel`
- `getAdminDisputesModel`
- `getMyWishlistEntries`
- `addTargetToWishlistEntry`
- `updateWishlistNotesEntry`
- `updateWishlistTrackerEntry`
- `getTransactionGuideModel`
- `answerTransactionGuideModel`
- `listGuideMeetingPlacesModel`

Legacy methods were intentionally kept during migration to avoid breaking untouched consumers.

## Validation Evidence

- `pnpm --filter @collexionis/lib build`
- `pnpm --filter @collexionis/mobile build`
- `pnpm --filter @collexionis/web build`

All three completed successfully after the migration.

## Follow-up

- Migrate remaining trading consumers still reading PascalCase directly.
- Once all consumers are aligned, deprecate legacy raw trading methods and shrink the compatibility surface.
