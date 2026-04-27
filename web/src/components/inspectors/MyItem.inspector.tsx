import { InspectorBibliography } from '@/components/inspectors/InspectorBibliography';
import { brandFont } from '@/components/shell/brand-font';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useInspector, UserAssetStatus, type UserItemCopy } from '@/contexts/InspectorContext';
import { cn } from '@/utils/utils';
import { inventoryApi, storageApi } from '@collexionis/lib';
import { getActiveActorId, getUserId } from '@/lib/browser';
import { ChevronLeft, ChevronRight, DollarSign, Flame, Gavel, ImagePlus, Plus, Shuffle, Star, Trash2, X } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';

interface MarketStatus {
  exchange?: boolean;
  sale?: boolean;
  auction?: boolean;
}

interface ItemCopyData {
  id?: string;
  nickname?: string;
  condition?: string;
  status?: string;
  quantity?: number;
  storageReference?: string;
  StorageReference?: string;
}

function parseInventoryImages(storageReference?: string | null): string[] {
  if (!storageReference) return [];
  const raw = String(storageReference).trim();
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((entry) => typeof entry === 'string' && entry.trim().length > 0);
    }
    if (Array.isArray(parsed?.images)) {
      return parsed.images.filter((entry: unknown) => typeof entry === 'string' && entry.trim().length > 0);
    }
  } catch {
    // Fallback to delimiter parsing
  }

  return raw
    .split(/[\n,]/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function extractImageUrls(source: unknown): string[] {
  if (!source) return [];
  if (Array.isArray(source)) {
    return source
      .flatMap((entry) => {
        if (typeof entry === 'string') return entry.trim() ? [entry.trim()] : [];
        if (entry && typeof entry === 'object' && typeof (entry as { url?: unknown }).url === 'string') {
          const url = String((entry as { url?: unknown }).url).trim();
          return url ? [url] : [];
        }
        return [];
      })
      .filter(Boolean);
  }
  if (typeof source === 'string') return parseInventoryImages(source);
  return [];
}

function buildInventoryImagesPayload(images: string[]): string {
  return JSON.stringify({ images });
}

function buildInventoryImageInputs(images: string[]) {
  return images.map((url, index) => ({
    url,
    isPrimary: index === 0,
    sortOrder: index,
    visibility: 'OWNER_ONLY' as const,
    source: 'collector_upload',
  }));
}

function buildCatalogImageSuggestionPayload(url: string) {
  return {
    catalogImages: [
      {
        url,
        isPrimary: true,
        sortOrder: 0,
        source: 'collector_suggestion',
      },
    ],
  };
}

interface MyItemInspectorProps {
  itemId?: string;
  userItemId?: string;
  itemName?: string;
  itemNumber?: string;
  nickname?: string;
  imageUrl?: string;
  rarity?: string;
  collectionName?: string;
  description?: string;
  userItems?: ItemCopyData[];
  activeCopyIndex?: number;
  condition?: string;
  acquisitionType?: string;
  currentValue?: number;
  status?: string;
  marketStatus?: MarketStatus;
  valueSummary?: {
    marketMin?: number;
    marketAvg?: number;
    marketMax?: number;
    estimatedValue?: number;
  };
  onMarketStatusUpdate?: (newStatus: MarketStatus) => void;
}

export function MyItemInspector({
  itemId,
  userItemId,
  itemName,
  itemNumber,
  nickname,
  imageUrl,
  rarity,
  collectionName,
  description,
  userItems = [],
  activeCopyIndex = 0,
  condition,
  acquisitionType,
  currentValue,
  status: initialStatus,
  marketStatus: initialMarketStatus,
  valueSummary,
  onMarketStatusUpdate,
}: MyItemInspectorProps) {
  const [copyIndex, setCopyIndex] = useState(activeCopyIndex);
  const { setInspectorData, inspectorData, suggestChange, updateInspectorField } = useInspector();
  const [marketStatus, setMarketStatus] = useState(initialMarketStatus);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [editFields, setEditFields] = useState<Record<string, string>>({});
  const [submittingField, setSubmittingField] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [pendingImageAction, setPendingImageAction] = useState<'add-inventory' | 'suggest-template' | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [inventoryImages, setInventoryImages] = useState<string[]>([]);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const hasMultipleCopies = userItems.length > 1;
  const activeCopy = userItems[copyIndex] || {};
  const copiesCount = userItems.length || 1;
  const progress = 100;
  const ownedLabel = `Copia ${copyIndex + 1}/${copiesCount}`;
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progress / 100) * circumference;
  const resolvedStatus = (activeCopy?.status ?? initialStatus) as string | undefined;
  const isOwned = !!(activeCopy?.id || userItemId) && resolvedStatus !== 'InWishlist';
  const resolvedItemId = itemId || inspectorData?.id || inspectorData?.itemId;
  const isWishlistActive = resolvedStatus === 'InWishlist';
  const isAddActive = !!resolvedStatus && resolvedStatus !== 'InWishlist';
  const currentStorageReference =
    (activeCopy?.storageReference as string | undefined) ||
    (activeCopy?.StorageReference as string | undefined) ||
    (inspectorData?.storageReference as string | undefined);
  const heroImageUrl = imageUrl || (inspectorData as any)?.primaryImageUrl || inventoryImages[0];

  const deriveMarketStatus = (status?: string, fallback?: MarketStatus): MarketStatus => {
    if (status === 'ForTrade' || status === UserAssetStatus.EXCHANGE) return { exchange: true };
    if (status === 'ForSale' || status === UserAssetStatus.SALE) return { sale: true };
    if (status === 'ForAuction' || status === UserAssetStatus.AUCTION) return { auction: true };
    return fallback ?? {};
  };

  // Sync local state with context when activeCopyIndex changes
  useEffect(() => {
    setCopyIndex(activeCopyIndex);
  }, [activeCopyIndex]);

  // Reset all state when userItemId changes (user selects different item)
  useEffect(() => {
    if (userItemId) {
      const derivedStatus = deriveMarketStatus(activeCopy?.status ?? initialStatus, initialMarketStatus);
      setMarketStatus(derivedStatus);
    }
  }, [userItemId, activeCopy?.status, initialStatus, initialMarketStatus]);

  useEffect(() => {
    setEditFields({
      nickname: String(activeCopy?.nickname || nickname || ''),
      condition: String(activeCopy?.condition || condition || ''),
      description: String(description || ''),
      collectionName: String(collectionName || ''),
      acquisitionType: String(acquisitionType || ''),
    });
  }, [
    activeCopy?.nickname,
    activeCopy?.condition,
    nickname,
    condition,
    description,
    collectionName,
    acquisitionType,
  ]);

  useEffect(() => {
    setInventoryImages(
      Array.from(
        new Set([
          ...extractImageUrls((activeCopy as any)?.inventoryImages),
          ...extractImageUrls((activeCopy as any)?.inventoryPrimaryImageUrl),
          ...extractImageUrls((inspectorData as any)?.inventoryImages),
          ...extractImageUrls((inspectorData as any)?.inventoryPrimaryImageUrl),
          ...extractImageUrls(currentStorageReference),
        ]),
      ),
    );
  }, [activeCopy, currentStorageReference, inspectorData]);

  const submitFieldSuggestion = async (field: string, label: string) => {
    const value = String(editFields[field] ?? '');
    const entityId = resolvedItemId || userItemId || activeCopy?.id;
    if (!entityId) {
      alert('No se encontró entidad para sugerir cambios.');
      return;
    }

    setSubmittingField(field);
    try {
      await suggestChange(
        field,
        value,
        `Actualización de ${label} desde inspector de items`,
        {
          entityType: 'ITEM',
          tableName: 'Item',
          entityId: String(entityId),
        },
      );

      updateInspectorField(field, value);
      alert('Sugerencia enviada a governance.');
    } catch (error) {
      console.error('Error suggesting item field update:', error);
      alert('No se pudo enviar la sugerencia.');
    } finally {
      setSubmittingField(null);
    }
  };

  const cycleCopy = (direction: 'prev' | 'next') => {
    if (!hasMultipleCopies) return;
    setCopyIndex((prev) => {
      const next = direction === 'next' ? prev + 1 : prev - 1;
      const normalized = ((next % userItems.length) + userItems.length) % userItems.length;
      const newCopy = userItems[normalized];
      setInspectorData && setInspectorData({
        ...(inspectorData || {}),
        userItemId: newCopy?.id,
        nickname: newCopy?.nickname,
        activeCopyIndex: normalized,
      });
      return normalized;
    });
  };

  const updateMarketType = async (
    type: 'TRADE' | 'SALE' | 'AUCTION',
    currentlyActive: boolean
  ) => {
    const targetItemId = activeCopy?.id || userItemId;
    if (!targetItemId || isUpdating) return;

    setIsUpdating(true);

    try {
      const actorId = getActiveActorId() || getUserId();
      if (!actorId) {
        throw new Error('No actor context found');
      }

      const statusMap = {
        TRADE: 'ForTrade',
        SALE: 'ForSale',
        AUCTION: 'ForAuction',
      } as const;

      const newStatus = currentlyActive ? 'Active' : statusMap[type];

      await inventoryApi.updateInventoryItem(targetItemId, {
        status: newStatus,
      });

      const newMarketStatus: MarketStatus = {
        exchange: newStatus === 'ForTrade',
        sale: newStatus === 'ForSale',
        auction: newStatus === 'ForAuction',
      };

      setMarketStatus(newMarketStatus);
      onMarketStatusUpdate?.(newMarketStatus);

      if (setInspectorData) {
        const mapToAssetStatus = (status?: string) => {
          switch (status) {
            case 'ForTrade':
              return UserAssetStatus.EXCHANGE;
            case 'ForSale':
              return UserAssetStatus.SALE;
            case 'ForAuction':
              return UserAssetStatus.AUCTION;
            case 'Active':
              return UserAssetStatus.OWNED;
            case 'Inactive':
              return UserAssetStatus.LOST;
            default:
              return undefined;
          }
        };
        const currentData = inspectorData || {};
        const updatedItems = Array.isArray(currentData.userItems)
          ? currentData.userItems.map((item, idx) =>
              idx === copyIndex
                ? ({ ...item, status: mapToAssetStatus(newStatus) } as UserItemCopy)
                : item
            )
          : currentData.userItems;
        setInspectorData({
          ...currentData,
          userItemId: targetItemId,
          status: mapToAssetStatus(newStatus),
          userItems: updatedItems as UserItemCopy[] | undefined,
          marketStatus: {
            exchange: newStatus === 'ForTrade',
            sale: newStatus === 'ForSale',
            auction: newStatus === 'ForAuction',
          },
        });
      }
    } catch (error) {
      console.error('Error updating market status:', error);
      const errorMessage =
        error instanceof Error ? error.message : 'Error al actualizar el estado de mercado';
      alert(errorMessage);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAddItem = async (status: 'Active' | 'InWishlist') => {
    const actorId = getActiveActorId() || getUserId();
    const targetItemId = activeCopy?.id || userItemId;
    if (!actorId || !resolvedItemId || isAdding) return;
    if (status === 'InWishlist' && isWishlistActive) return;
    if (status === 'Active' && isAddActive) return;
    setIsAdding(true);
    try {
      if (status === 'Active' && resolvedStatus === 'InWishlist' && targetItemId) {
        await inventoryApi.updateInventoryItem(targetItemId, { status: 'Active' });
        if (setInspectorData) {
          const currentData = inspectorData || {};
          const updatedItems = Array.isArray(currentData.userItems)
            ? currentData.userItems.map((item, idx) =>
                idx === copyIndex ? ({ ...item, status: UserAssetStatus.OWNED } as UserItemCopy) : item
              )
            : currentData.userItems;
          setInspectorData({
            ...currentData,
            userItemId: targetItemId,
            status: UserAssetStatus.OWNED,
            userItems: updatedItems as UserItemCopy[] | undefined,
          });
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('inventory:items-changed', { detail: { itemId: resolvedItemId } }));
        }
        return;
      }
      const created = await inventoryApi.addItemToInventory({
        userId: actorId,
        itemId: resolvedItemId,
        status,
      });
      const newId = created?.id;
      const mappedStatus = status === 'Active' ? UserAssetStatus.OWNED : undefined;
      if (setInspectorData) {
        setInspectorData({
          ...(inspectorData || {}),
          userItemId: newId || userItemId,
          status: mappedStatus,
          userItems: newId
            ? [{ id: newId, status: mappedStatus } as UserItemCopy]
            : inspectorData?.userItems,
          activeCopyIndex: 0,
        });
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('inventory:items-changed', { detail: { itemId: resolvedItemId } }));
      }
    } catch (error) {
      console.error('Error adding item:', error);
      alert('Error al agregar el item');
    } finally {
      setIsAdding(false);
    }
  };

  const handleRemoveCopy = async () => {
    const targetItemId = activeCopy?.id || userItemId;
    if (!targetItemId || isRemoving) return;

    const confirmed = window.confirm('¿Eliminar esta copia del inventario?');
    if (!confirmed) return;

    setIsRemoving(true);
    try {
      await inventoryApi.removeItemFromInventory(targetItemId);

      if (setInspectorData) {
        const currentData = inspectorData || {};
        const currentItems = Array.isArray(currentData.userItems) ? currentData.userItems : [];
        const remainingItems = currentItems.filter((item) => item.id !== targetItemId);
        const nextIndex = remainingItems.length > 0 ? Math.min(copyIndex, remainingItems.length - 1) : 0;
        const nextCopy = remainingItems[nextIndex];

        setCopyIndex(nextIndex);
        setInspectorData({
          ...currentData,
          userItemId: nextCopy?.id,
          userItems: remainingItems.length > 0 ? remainingItems : undefined,
          activeCopyIndex: nextIndex,
          status: nextCopy?.status,
        });
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('inventory:items-changed', { detail: { itemId: resolvedItemId } }));
      }
    } catch (error) {
      console.error('Error removing item copy:', error);
      alert('Error al eliminar la copia');
    } finally {
      setIsRemoving(false);
    }
  };

  const fileToBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      reader.readAsDataURL(file);
    });

  const triggerImagePicker = (action: 'add-inventory' | 'suggest-template') => {
    if (isUploadingImage) return;
    setPendingImageAction(action);
    imageInputRef.current?.click();
  };

  const handleImageFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const action = pendingImageAction;
    event.currentTarget.value = '';
    setPendingImageAction(null);

    if (!file || !action) return;

    const targetItemId = activeCopy?.id || userItemId;
    if (!targetItemId && action === 'add-inventory') {
      alert('No se encontró la copia del inventario para guardar la imagen.');
      return;
    }

    if (!resolvedItemId) {
      alert('No se encontró el item para procesar la imagen.');
      return;
    }

    setIsUploadingImage(true);
    try {
      const fileContent = await fileToBase64(file);
      const upload = await storageApi.upload({
        scope: 'itemImage',
        entityId: resolvedItemId,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        file: fileContent,
        makePublic: true,
      });

      const uploadedUrl = upload.publicUrl || upload.signedUrl;
      if (!uploadedUrl) {
        throw new Error('No se obtuvo URL pública de la imagen cargada.');
      }

      if (action === 'suggest-template') {
        await suggestChange(
          'catalogImages',
          buildCatalogImageSuggestionPayload(uploadedUrl).catalogImages,
          'Usuario sugiere nueva imagen para la plantilla del item',
          {
            entityType: 'ITEM',
            tableName: 'Item',
            entityId: String(resolvedItemId),
            oldValue: imageUrl || undefined,
            newValueOverride: uploadedUrl,
            payload: buildCatalogImageSuggestionPayload(uploadedUrl),
          },
        );
        alert('Sugerencia de imagen enviada a governance.');
        return;
      }

      const nextImages = Array.from(new Set([...inventoryImages, uploadedUrl]));
      const legacyPayload = buildInventoryImagesPayload(nextImages);
      await inventoryApi.updateInventoryItem(String(targetItemId), {
        storageReference: legacyPayload,
        inventoryPrimaryImageUrl: nextImages[0],
        inventoryImages: buildInventoryImageInputs(nextImages),
      });
      setInventoryImages(nextImages);

      if (setInspectorData) {
        const currentData = inspectorData || {};
        const updatedItems = Array.isArray(currentData.userItems)
          ? currentData.userItems.map((item, idx) =>
              idx === copyIndex
                ? ({
                    ...item,
                    storageReference: legacyPayload,
                    StorageReference: legacyPayload,
                    inventoryPrimaryImageUrl: nextImages[0],
                    inventoryImages: buildInventoryImageInputs(nextImages),
                  } as UserItemCopy)
                : item
            )
          : currentData.userItems;
        setInspectorData({
          ...currentData,
          storageReference: legacyPayload,
          inventoryPrimaryImageUrl: nextImages[0],
          inventoryImages: buildInventoryImageInputs(nextImages),
          userItems: updatedItems as UserItemCopy[] | undefined,
        });
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('inventory:items-changed', { detail: { itemId: resolvedItemId } }));
      }
    } catch (error) {
      console.error('Error processing image action:', error);
      alert('No se pudo procesar la imagen.');
    } finally {
      setIsUploadingImage(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-transparent text-foreground">
      <div className="flex-shrink-0 relative border-b border-border/40">
        <div className="sticky top-0 z-20 aspect-video w-full overflow-hidden flex flex-col items-center justify-center">
          {heroImageUrl ? (
            <Image
              src={heroImageUrl}
              alt={itemName || 'Item'}
              fill
              className="object-cover opacity-90 brightness-110"
              sizes="(max-width: 768px) 100vw, 33vw"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <button
                type="button"
                disabled={isUploadingImage}
                onClick={() => triggerImagePicker('add-inventory')}
                className="inline-flex items-center gap-2 rounded-full border border-dashed border-border/50 bg-background/35 px-4 py-2 text-sm font-semibold text-foreground/80 hover:border-accent/60 hover:text-accent transition-colors disabled:opacity-60"
                aria-label="Agregar imagen al inventario"
              >
                <Plus className="h-4 w-4" />
                <span>{isUploadingImage ? 'Subiendo...' : 'Agregar imagen'}</span>
              </button>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/40 to-transparent pointer-events-none" />

          {heroImageUrl && (
            <div className="absolute top-4 right-4 z-30 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPreviewOpen(true)}
                className="inline-flex items-center rounded-full border border-border/40 bg-background/35 px-3 py-1.5 text-xs font-semibold text-foreground/90 hover:bg-background/50 transition-colors"
              >
                Ver imagen
              </button>
              <button
                type="button"
                onClick={() => triggerImagePicker('suggest-template')}
                disabled={isUploadingImage}
                className="inline-flex items-center rounded-full border border-border/40 bg-background/35 px-3 py-1.5 text-xs font-semibold text-foreground/90 hover:bg-background/50 transition-colors disabled:opacity-60"
              >
                Sugerir nueva imagen
              </button>
              <button
                type="button"
                onClick={() => triggerImagePicker('add-inventory')}
                disabled={isUploadingImage}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/40 bg-background/35 text-foreground/90 hover:bg-background/50 transition-colors disabled:opacity-60"
                aria-label="Agregar imagen al inventario"
              >
                <ImagePlus className="h-4 w-4" />
              </button>
            </div>
          )}

          {hasMultipleCopies && (
            <div className="absolute top-4 left-0 right-0 flex items-center justify-between px-4 z-30">
              <button
                onClick={() => cycleCopy('prev')}
                className="group flex items-center justify-center w-8 h-8 rounded-full bg-background/20 backdrop-blur-sm border border-border/25 hover:bg-background/30 hover:border-border/40 transition-colors"
                aria-label="Copia anterior"
              >
                <ChevronLeft className="h-5 w-5 text-foreground/70 group-hover:text-foreground transition-colors" />
              </button>
              <div className="flex items-center gap-1">
                {userItems.map((_, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      'w-1.5 h-1.5 rounded-full transition-all',
                      idx === copyIndex
                        ? 'bg-accent w-3'
                        : 'bg-foreground/20'
                    )}
                  />
                ))}
              </div>
              <button
                onClick={() => cycleCopy('next')}
                className="group flex items-center justify-center w-8 h-8 rounded-full bg-background/20 backdrop-blur-sm border border-border/25 hover:bg-background/30 hover:border-border/40 transition-colors"
                aria-label="Siguiente copia"
              >
                <ChevronRight className="h-5 w-5 text-foreground/70 group-hover:text-foreground transition-colors" />
              </button>
            </div>
          )}

          <div className="absolute bottom-6 left-6 flex flex-col items-start z-10">
            <span className="text-[10px] font-semibold tracking-[0.22em] text-accent/90 uppercase max-w-[70vw] truncate">
              {activeCopy?.nickname || nickname}
            </span>
            <span
              className={cn(
                brandFont.className,
                'text-[18px] font-semibold text-foreground/95 tracking-tight max-w-[70vw] truncate'
              )}
            >
              {itemName || 'Item sin nombre'}
            </span>
            <span className="text-xs font-medium text-foreground/70">#{itemNumber}</span>
            <div className="w-20 h-[2px] bg-gradient-to-r from-accent/60 via-accent/10 to-transparent mt-1 mb-1" />
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar p-5 space-y-5">
        {/* Módulo Estado General tipo instrumento */}
        <div className="w-full rounded-xl bg-background/10 border border-border/25 backdrop-blur-sm p-5 flex flex-row gap-6 items-center">
          <div className="flex flex-col items-center justify-center min-w-[80px] relative">
            <span className="text-xs font-bold text-muted-foreground mb-2 font-sans">
              {ownedLabel}
            </span>
            <svg width="56" height="56" viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" strokeWidth="6" className="text-muted-foreground" />
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 0.6s' }}
                className="text-accent"
              />
              <text x="32" y="38" textAnchor="middle" fontSize="16" fill="currentColor" fontWeight="bold" className="text-accent">{Math.round(progress)}%</text>
            </svg>
          </div>
          <div className="flex flex-col gap-2 justify-center flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground">Condición</span>
              <span className="px-2 py-1 rounded-full bg-background/20 text-foreground/80 font-mono text-xs border border-border/30 whitespace-nowrap">
                {activeCopy?.condition || condition || 'N/A'}
              </span>
              <span className="text-xs font-semibold text-muted-foreground ml-2">Rareza</span>
              <span className="px-2 py-1 rounded-full bg-background/20 text-foreground/80 font-mono text-xs border border-border/30 whitespace-nowrap">
                {rarity || 'N/A'}
              </span>
              <span className="text-xs font-semibold text-muted-foreground ml-2">Colección</span>
              <span className="px-2 py-1 rounded-full bg-background/20 text-foreground/80 font-mono text-xs border border-border/30 whitespace-nowrap max-w-[200px] truncate">
                {collectionName || 'N/A'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="text-xs font-semibold text-muted-foreground">Estado</span>
              <span className="px-2 py-1 rounded bg-background/20 text-foreground/80 font-sans text-xs border border-border/30 whitespace-nowrap">
                {activeCopy?.status || initialStatus || 'N/A'}
              </span>
              {acquisitionType && (
                <>
                  <span className="text-xs font-semibold text-muted-foreground ml-2">Adquisición</span>
                  <span className="px-2 py-1 rounded bg-background/20 text-foreground/80 font-sans text-xs border border-border/30 whitespace-nowrap">
                    {acquisitionType}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {isOwned ? (
          <Card className="bg-background/10 border border-border/25 shadow-none">
            <div className="p-4 space-y-3">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold text-center">
                Estado de mercado
              </p>

              <div className="flex flex-col gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isUpdating}
                  onClick={() => updateMarketType('TRADE', !!marketStatus?.exchange)}
                  className={cn(
                    'flex items-center gap-3 h-auto py-2.5 px-3 text-sm font-medium border-2 transition-all rounded-lg',
                    marketStatus?.exchange
                      ? 'border-accent/70 bg-accent/12 text-foreground'
                      : 'border-border/40 bg-background/40 text-foreground/80 hover:bg-background/60 hover:border-border/60'
                  )}
                >
                  <Shuffle className={cn('h-5 w-5', marketStatus?.exchange && 'text-accent animate-pulse')} />
                  <span className="flex-1 text-left">Intercambio</span>
                  {marketStatus?.exchange && <div className="w-2 h-2 rounded-full bg-accent ml-auto" />}
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={isUpdating}
                  onClick={() => updateMarketType('SALE', !!marketStatus?.sale)}
                  className={cn(
                    'flex items-center gap-3 h-auto py-2.5 px-3 text-sm font-medium border-2 transition-all rounded-lg',
                    marketStatus?.sale
                      ? 'border-accent/70 bg-accent/12 text-foreground'
                      : 'border-border/40 bg-background/40 text-foreground/80 hover:bg-background/60 hover:border-border/60'
                  )}
                >
                  <DollarSign className={cn('h-5 w-5', marketStatus?.sale && 'text-accent animate-pulse')} />
                  <span className="flex-1 text-left">Venta</span>
                  {marketStatus?.sale && <div className="w-2 h-2 rounded-full bg-accent ml-auto" />}
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={isUpdating}
                  onClick={() => updateMarketType('AUCTION', !!marketStatus?.auction)}
                  className={cn(
                    'flex items-center gap-3 h-auto py-2.5 px-3 text-sm font-medium border-2 transition-all rounded-lg',
                    marketStatus?.auction
                      ? 'border-accent/70 bg-accent/12 text-foreground'
                      : 'border-border/40 bg-background/40 text-foreground/80 hover:bg-background/60 hover:border-border/60'
                  )}
                >
                  <Gavel className={cn('h-5 w-5', marketStatus?.auction && 'text-accent animate-pulse')} />
                  <span className="flex-1 text-left">Puja</span>
                  {marketStatus?.auction && <div className="w-2 h-2 rounded-full bg-accent ml-auto" />}
                </Button>
              </div>
            </div>
          </Card>
        ) : (
          <Card className="bg-background/10 border border-border/25 shadow-none">
            <div className="p-4 space-y-3">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold text-center">
                Añadir a mi inventario
              </p>
              <div className="flex flex-col gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isAdding || !resolvedItemId}
                  onClick={() => handleAddItem('Active')}
                  className={cn(
                    'flex items-center gap-3 h-auto py-2.5 px-3 text-sm font-medium border-2 transition-all rounded-lg',
                    isAddActive
                      ? 'border-accent/70 bg-accent/12 text-foreground'
                      : 'border-border/40 bg-background/40 text-foreground/80 hover:bg-background/60 hover:border-border/60'
                  )}
                >
                  <Plus className={cn('h-5 w-5', isAddActive && 'text-accent animate-pulse')} />
                  <span className="flex-1 text-left">Agregar</span>
                  {isAddActive && <div className="w-2 h-2 rounded-full bg-accent ml-auto" />}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isAdding || !resolvedItemId}
                  onClick={() => handleAddItem('InWishlist')}
                  className={cn(
                    'flex items-center gap-3 h-auto py-2.5 px-3 text-sm font-medium border-2 transition-all rounded-lg',
                    isWishlistActive
                      ? 'border-accent/70 bg-accent/12 text-foreground'
                      : 'border-border/40 bg-background/40 text-foreground/80 hover:bg-background/60 hover:border-border/60'
                  )}
                >
                  <Star className={cn('h-5 w-5', isWishlistActive && 'text-accent animate-pulse')} />
                  <span className="flex-1 text-left">Wishlist</span>
                  {isWishlistActive && <div className="w-2 h-2 rounded-full bg-accent ml-auto" />}
                </Button>
              </div>
            </div>
          </Card>
        )}

        {(activeCopy?.id || userItemId) && (
          <Card className="bg-background/10 border border-border/25 shadow-none">
            <div className="p-3">
              <Button
                variant="outline"
                size="sm"
                disabled={isRemoving}
                onClick={handleRemoveCopy}
                className="w-full flex items-center gap-2 border-border/40 bg-background/40 text-foreground/80 hover:bg-background/60 hover:border-border/60"
              >
                <Trash2 className="h-4 w-4" />
                <span>Eliminar esta copia</span>
              </Button>
            </div>
          </Card>
        )}

        {/* Valores */}
        <Card className="border border-border/25 bg-background/10 shadow-none">
          <div className="grid grid-cols-2 gap-3 p-4 text-sm text-foreground">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Valor interno
              </p>
              <p className="flex items-center gap-2 text-lg font-semibold text-foreground">
                <Flame className="h-4 w-4" />
                {valueSummary?.estimatedValue !== undefined
                  ? `${valueSummary.estimatedValue}`
                  : currentValue !== undefined
                    ? `${currentValue}`
                    : 'N/D'}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Mercado (min/avg/max)
              </p>
              <p className="font-semibold text-foreground">
                {valueSummary?.marketMin !== undefined ? `${valueSummary.marketMin}` : '—'} /{' '}
                {valueSummary?.marketAvg !== undefined ? `${valueSummary.marketAvg}` : '—'} /{' '}
                {valueSummary?.marketMax !== undefined ? `${valueSummary.marketMax}` : '—'}
              </p>
            </div>
          </div>
        </Card>

        {/* Descripción */}
        {description && (
          <Card className="border border-border/25 bg-background/10 shadow-none p-4 text-sm text-foreground leading-relaxed">
            {description}
          </Card>
        )}

        <Card className="border border-border/25 bg-background/10 shadow-none">
          <div className="p-4 space-y-4">
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold">
              Edición controlada (governance)
            </p>

            {[
              { field: 'nickname', label: 'Nickname' },
              { field: 'condition', label: 'Condición' },
              { field: 'collectionName', label: 'Colección' },
              { field: 'acquisitionType', label: 'Adquisición' },
              { field: 'description', label: 'Descripción' },
            ].map(({ field, label }) => (
              <div key={field} className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">{label}</label>
                <div className="flex gap-2">
                  {field === 'description' ? (
                    <textarea
                      value={editFields[field] ?? ''}
                      onChange={(e) =>
                        setEditFields((prev) => ({
                          ...prev,
                          [field]: e.target.value,
                        }))
                      }
                      className="min-h-[74px] flex-1 rounded-md border border-border/40 bg-background/50 px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
                    />
                  ) : (
                    <input
                      value={editFields[field] ?? ''}
                      onChange={(e) =>
                        setEditFields((prev) => ({
                          ...prev,
                          [field]: e.target.value,
                        }))
                      }
                      className="h-9 flex-1 rounded-md border border-border/40 bg-background/50 px-3 text-sm text-foreground outline-none focus:border-accent"
                    />
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0 border-border/40 bg-background/40"
                    disabled={submittingField === field}
                    onClick={() => submitFieldSuggestion(field, label)}
                  >
                    {submittingField === field ? 'Enviando...' : 'Sugerir'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <InspectorBibliography
          data={inspectorData ?? null}
          activeCopy={{
            id: activeCopy?.id,
            nickname: activeCopy?.nickname,
            status: activeCopy?.status,
            condition: activeCopy?.condition,
            quantity: activeCopy?.quantity,
          }}
        />
      </div>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageFileChange}
      />

      {isPreviewOpen && heroImageUrl && (
        <div className="fixed inset-0 z-[100] bg-background/90 backdrop-blur-sm flex items-start justify-center p-4 pt-14">
          <div className="relative w-full max-w-5xl aspect-video rounded-xl overflow-hidden border border-border/40 bg-card/30">
            <Image
              src={heroImageUrl}
              alt={itemName || 'Vista ampliada'}
              fill
              className="object-contain"
              sizes="100vw"
            />
            <button
              type="button"
              onClick={() => setIsPreviewOpen(false)}
              className="absolute top-3 right-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/50 bg-background/50 text-foreground hover:bg-background/70"
              aria-label="Cerrar vista de imagen"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
