import { governanceApi, inventoryApi } from '@collexionis/lib';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useI18n } from '@/contexts/I18nContext';
import type { InspectorActionId } from '@/components/inspectors/InspectorActionsRow';

type ContentReportEntityType =
  | 'COLLECTION'
  | 'ITEM'
  | 'ITEM_VERSION'
  | 'COLLECTION_TAG'
  | 'COLLECTION_TYPE'
  | 'PUBLISHER';

export type ContentReportReason =
  | 'COPY_OF_ORIGINAL'
  | 'RULES_INFRINGEMENT'
  | 'INAPPROPRIATE_CONTENT'
  | 'SPAM_OR_LOW_QUALITY'
  | 'WRONG_DATA'
  | 'OTHER';

interface ReportTarget {
  entityType: ContentReportEntityType;
  entityId: string;
}

export interface UseInspectorActionsResult {
  busyAction: InspectorActionId | null;
  actionError: string | null;
  clearError: () => void;
  /** Submit a content report (called from the custom `ReportReasonModal`). */
  submitReport: (target: ReportTarget, reason: ContentReportReason) => Promise<boolean>;
  /** @deprecated Use the `ReportReasonModal` UI + `submitReport` instead. */
  promptReport: (target: ReportTarget) => void;
  deleteUserCollection: (id: string) => Promise<boolean>;
  deleteUserItem: (id: string) => Promise<boolean>;
  moveUserItem: (userItemId: string, targetUserCollectionId: string) => Promise<boolean>;
  giftUserItem: (userItemId: string, recipientActorId: string) => Promise<boolean>;
  giftUserCollection: (userCollectionId: string, recipientActorId: string) => Promise<boolean>;
  moveDuplicates: (
    sourceUserCollectionId: string,
    targetUserCollectionId: string,
  ) => Promise<{ ok: boolean; movedCount: number }>;
  setUserItemPurchasePrice: (
    userItemId: string,
    price: number | null,
    currency?: string,
  ) => Promise<boolean>;
}

/**
 * Cross-cutting actions used by every inspector row (Collection, Item, ...).
 * Owns the network round-trips, busy state, and toast/alert UX so each
 * inspector only wires the buttons.
 */
export function useInspectorActions(): UseInspectorActionsResult {
  const { t } = useI18n();
  const [busyAction, setBusyAction] = useState<InspectorActionId | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const clearError = useCallback(() => setActionError(null), []);

  const guard = useCallback(
    async <T>(action: InspectorActionId, fn: () => Promise<T>): Promise<T | null> => {
      setBusyAction(action);
      setActionError(null);
      try {
        return await fn();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setActionError(message);
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [],
  );

  const submitReport = useCallback(
    async (target: ReportTarget, reason: ContentReportReason): Promise<boolean> => {
      const ok = await guard('report', async () => {
        await governanceApi.createReport({
          EntityType: target.entityType,
          EntityId: target.entityId,
          Reason: reason,
        });
        return true;
      });
      if (ok) Alert.alert(t('common.reportSent'));
      else if (actionError) Alert.alert(t('common.reportFailed'), actionError);
      return Boolean(ok);
    },
    [guard, t, actionError],
  );

  const promptReport = useCallback(
    (target: ReportTarget) => {
      Alert.alert(t('inspectorActions.reportPickReason'), undefined, [
        {
          text: t('inspectorActions.reasonCopy'),
          onPress: () => void submitReport(target, 'COPY_OF_ORIGINAL'),
        },
        {
          text: t('inspectorActions.reasonRules'),
          onPress: () => void submitReport(target, 'RULES_INFRINGEMENT'),
        },
        {
          text: t('inspectorActions.reasonInappropriate'),
          onPress: () => void submitReport(target, 'INAPPROPRIATE_CONTENT'),
        },
        {
          text: t('inspectorActions.reasonSpam'),
          onPress: () => void submitReport(target, 'SPAM_OR_LOW_QUALITY'),
        },
        {
          text: t('inspectorActions.reasonWrongData'),
          onPress: () => void submitReport(target, 'WRONG_DATA'),
        },
        { text: t('inspectorActions.cancel'), style: 'cancel' },
      ]);
    },
    [submitReport, t],
  );

  const deleteUserCollection = useCallback(
    async (id: string) => {
      const ok = await guard('delete', async () => {
        await inventoryApi.removeUserCollection(id);
        return true;
      });
      return Boolean(ok);
    },
    [guard],
  );

  const deleteUserItem = useCallback(
    async (id: string) => {
      const ok = await guard('delete', async () => {
        await inventoryApi.removeItemFromInventory(id);
        return true;
      });
      return Boolean(ok);
    },
    [guard],
  );

  const moveUserItem = useCallback(
    async (userItemId: string, targetUserCollectionId: string) => {
      const ok = await guard('move', async () => {
        await inventoryApi.moveUserItem(userItemId, targetUserCollectionId);
        return true;
      });
      return Boolean(ok);
    },
    [guard],
  );

  const giftUserItem = useCallback(
    async (userItemId: string, recipientActorId: string) => {
      const ok = await guard('gift', async () => {
        await inventoryApi.giftUserItem(userItemId, recipientActorId);
        return true;
      });
      return Boolean(ok);
    },
    [guard],
  );

  const giftUserCollection = useCallback(
    async (userCollectionId: string, recipientActorId: string) => {
      const ok = await guard('gift', async () => {
        await inventoryApi.giftUserCollection(userCollectionId, recipientActorId);
        return true;
      });
      return Boolean(ok);
    },
    [guard],
  );

  const moveDuplicates = useCallback(
    async (sourceUserCollectionId: string, targetUserCollectionId: string) => {
      const result = await guard('move', async () => {
        const r = await inventoryApi.moveDuplicates(sourceUserCollectionId, targetUserCollectionId);
        return r;
      });
      return { ok: Boolean(result), movedCount: result?.movedCount ?? 0 };
    },
    [guard],
  );

  const setUserItemPurchasePrice = useCallback(
    async (userItemId: string, price: number | null, currency?: string) => {
      const ok = await guard('price', async () => {
        await inventoryApi.setUserItemPurchasePrice(userItemId, price, currency);
        return true;
      });
      return Boolean(ok);
    },
    [guard],
  );

  return {
    busyAction,
    actionError,
    clearError,
    submitReport,
    promptReport,
    deleteUserCollection,
    deleteUserItem,
    moveUserItem,
    giftUserItem,
    giftUserCollection,
    moveDuplicates,
    setUserItemPurchasePrice,
  };
}
