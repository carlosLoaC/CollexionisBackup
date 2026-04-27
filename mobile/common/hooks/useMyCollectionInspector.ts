import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { inventoryApi } from '@collexionis/lib';
import type { DisplayCollection } from '@collexionis/lib/models';

export type MyCollectionInspectorInput = {
  visible: boolean;
  userCollectionId: string | null;
  collectionId?: string | null;
  copies?: DisplayCollection[];
  selectedCopyId?: string | null;
  onClose: () => void;
};

type MarketStatus = {
  exchange: boolean;
  sale: boolean;
  auction: boolean;
};

type InventoryDrafts = Record<string, string>;

export type MyCollectionInspectorHandle = {
  data: DisplayCollection | null;
  isLoading: boolean;
  actionError: string | null;
  copyIndex: number;
  setCopyIndex: (idx: number) => void;
  copiesList: DisplayCollection[];
  activeCopy: DisplayCollection | null;
  resolvedCollectionId: string;
  resolvedUserCollectionId: string;
  activeStatus: string;
  marketStatus: MarketStatus;
  inventoryDrafts: InventoryDrafts;
  hasBasicInventory: boolean;
  hasMarketValuation: boolean;
  canForTrade: boolean;
  canForSale: boolean;
  canForAuction: boolean;
  setInventoryDraft: (key: string, value: string) => void;
  updateMarketType: (type: 'TRADE' | 'SALE' | 'AUCTION', currentlyActive: boolean) => void;
  flushPendingChanges: () => Promise<void>;
  handleClose: () => Promise<void>;
};

function toText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function useMyCollectionInspector(input: MyCollectionInspectorInput): MyCollectionInspectorHandle {
  const {
    visible,
    userCollectionId,
    collectionId,
    copies,
    selectedCopyId,
    onClose,
  } = input;

  const [data, setData] = useState<DisplayCollection | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copyIndex, setCopyIndex] = useState(0);
  const [activeStatus, setActiveStatus] = useState('Active');
  const [marketStatus, setMarketStatus] = useState<MarketStatus>({ exchange: false, sale: false, auction: false });
  const [inventoryDrafts, setInventoryDrafts] = useState<InventoryDrafts>({});

  const lastNonEmptyCopiesRef = useRef<DisplayCollection[]>([]);

  useEffect(() => {
    if (!visible || !userCollectionId) return;
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setActionError(null);
      try {
        const result = await inventoryApi.getUserCollectionById(userCollectionId);
        if (cancelled) return;
        setData((result as DisplayCollection) || null);
      } catch (err) {
        if (!cancelled) {
          setActionError(err instanceof Error ? err.message : 'No se pudo cargar la coleccion');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [visible, userCollectionId]);

  const resolvedCopies = useMemo(() => {
    const next = Array.isArray(copies) ? copies : [];
    if (next.length > 0) {
      lastNonEmptyCopiesRef.current = next;
      return next;
    }
    if (lastNonEmptyCopiesRef.current.length > 0) {
      return lastNonEmptyCopiesRef.current;
    }
    return [];
  }, [copies]);

  const copiesList = useMemo(() => {
    if (resolvedCopies.length > 0) return resolvedCopies;
    if (data) return [data];
    return [];
  }, [resolvedCopies, data]);

  const activeCopy = useMemo(() => {
    if (!copiesList.length) return data;
    return copiesList[Math.max(0, Math.min(copyIndex, copiesList.length - 1))] || null;
  }, [copiesList, copyIndex, data]);

  useEffect(() => {
    if (!visible || !selectedCopyId || copiesList.length === 0) return;
    const idx = copiesList.findIndex((c) => String(c?.id || '') === String(selectedCopyId));
    if (idx >= 0) setCopyIndex(idx);
  }, [visible, selectedCopyId, copiesList]);

  useEffect(() => {
    const status = toText(activeCopy?.status) || 'Active';
    setActiveStatus(status);
    setMarketStatus({
      exchange: status === 'ForTrade',
      sale: status === 'ForSale',
      auction: status === 'ForAuction',
    });
    setInventoryDrafts((prev) => ({
      ...prev,
      status,
      acquisitionType: toText(activeCopy?.acquisitionType),
      condition: toText(activeCopy?.condition),
      nickname: toText(activeCopy?.nickname),
      pricePaid: toText(activeCopy?.pricePaid),
      currency: toText(activeCopy?.currency),
      currentEstimatedValue: toText(activeCopy?.currentEstimatedValue),
      location: toText(activeCopy?.location),
      storageReference: toText((activeCopy as any)?.storageReference),
      notes: toText(activeCopy?.notes),
      specialCharacteristics: toText(activeCopy?.specialCharacteristics),
    }));
  }, [activeCopy?.id]);

  const hasBasicInventory = useMemo(() => {
    return Boolean((inventoryDrafts.condition || '').trim() && (inventoryDrafts.acquisitionType || '').trim());
  }, [inventoryDrafts.condition, inventoryDrafts.acquisitionType]);

  const hasMarketValuation = useMemo(() => {
    const paid = Number(inventoryDrafts.pricePaid || 0);
    const estimated = Number(inventoryDrafts.currentEstimatedValue || 0);
    return Number.isFinite(paid) && paid > 0 || Number.isFinite(estimated) && estimated > 0;
  }, [inventoryDrafts.pricePaid, inventoryDrafts.currentEstimatedValue]);

  const canForTrade = hasBasicInventory;
  const canForSale = canForTrade && hasMarketValuation;
  const canForAuction = canForSale;

  const resolvedCollectionId = String(
    collectionId ||
    activeCopy?.collectionId ||
    data?.collectionId ||
    '',
  );

  const resolvedUserCollectionId = String(activeCopy?.id || userCollectionId || '');

  const setInventoryDraft = useCallback((key: string, value: string) => {
    setInventoryDrafts((prev) => ({ ...prev, [key]: value }));
  }, []);

  const updateMarketType = useCallback((type: 'TRADE' | 'SALE' | 'AUCTION', currentlyActive: boolean) => {
    if (!resolvedUserCollectionId || isLoading) return;

    const statusMap = {
      TRADE: 'ForTrade',
      SALE: 'ForSale',
      AUCTION: 'ForAuction',
    } as const;

    const previousStatus = activeStatus || 'Active';
    const newStatus = currentlyActive ? 'Active' : statusMap[type];

    if (!currentlyActive && (newStatus === 'ForSale' || newStatus === 'ForAuction') && !hasMarketValuation) {
      setActionError('Venta/Subasta requiere valor: define PricePaid o CurrentEstimatedValue > 0 en inventario.');
      return;
    }

    if (!currentlyActive && newStatus === 'ForTrade' && !hasBasicInventory) {
      setActionError('Trueque requiere condicion y tipo de adquisicion en inventario.');
      return;
    }

    setActionError(null);
    setActiveStatus(newStatus);
    setMarketStatus({
      exchange: newStatus === 'ForTrade',
      sale: newStatus === 'ForSale',
      auction: newStatus === 'ForAuction',
    });
    setInventoryDrafts((prev) => ({ ...prev, status: newStatus }));

    void (async () => {
      try {
        await inventoryApi.updateUserCollection(resolvedUserCollectionId, { Status: newStatus });
        emitInventoryRefresh('collections');
        emitInventoryRefresh('wishlist');
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'No se pudo actualizar el estado de mercado');
        setActiveStatus(previousStatus);
        setMarketStatus({
          exchange: previousStatus === 'ForTrade',
          sale: previousStatus === 'ForSale',
          auction: previousStatus === 'ForAuction',
        });
        setInventoryDrafts((prev) => ({ ...prev, status: previousStatus }));
      }
    })();
  }, [resolvedUserCollectionId, isLoading, activeStatus, hasMarketValuation, hasBasicInventory]);

  const flushPendingChanges = useCallback(async () => {
    if (!resolvedUserCollectionId) return;
    const payload: Record<string, unknown> = {};

    const setIfChanged = (
      contractKey: string,
      draftKey: keyof InventoryDrafts,
      sourceKey: keyof DisplayCollection,
    ) => {
      const nextValue = toText(inventoryDrafts[draftKey]).trim();
      const prevValue = toText((activeCopy as any)?.[sourceKey]).trim();
      if (nextValue === prevValue) return;
      if (!nextValue) {
        payload[contractKey] = undefined;
        return;
      }
      if (sourceKey === 'pricePaid' || sourceKey === 'currentEstimatedValue') {
        const numeric = Number(nextValue);
        if (Number.isFinite(numeric)) {
          payload[contractKey] = numeric;
        }
        return;
      }
      payload[contractKey] = nextValue;
    };

    setIfChanged('AcquisitionType', 'acquisitionType', 'acquisitionType');
    setIfChanged('Condition', 'condition', 'condition');
    setIfChanged('Nickname', 'nickname', 'nickname');
    setIfChanged('PricePaid', 'pricePaid', 'pricePaid');
    setIfChanged('Currency', 'currency', 'currency');
    setIfChanged('CurrentEstimatedValue', 'currentEstimatedValue', 'currentEstimatedValue');
    setIfChanged('Location', 'location', 'location');
    setIfChanged('Notes', 'notes', 'notes');
    setIfChanged('SpecialCharacteristics', 'specialCharacteristics', 'specialCharacteristics');

    if (Object.keys(payload).length === 0) return;

    await inventoryApi.updateUserCollection(resolvedUserCollectionId, payload as any);
  }, [resolvedUserCollectionId, inventoryDrafts, activeCopy]);

  const handleClose = useCallback(async () => {
    try {
      await flushPendingChanges();
    } catch {
      // Best effort flush on close.
    }
    onClose();
  }, [flushPendingChanges, onClose]);

  return {
    data,
    isLoading,
    actionError,
    copyIndex,
    setCopyIndex,
    copiesList,
    activeCopy,
    resolvedCollectionId,
    resolvedUserCollectionId,
    activeStatus,
    marketStatus,
    inventoryDrafts,
    hasBasicInventory,
    hasMarketValuation,
    canForTrade,
    canForSale,
    canForAuction,
    setInventoryDraft,
    updateMarketType,
    flushPendingChanges,
    handleClose,
  };
}
