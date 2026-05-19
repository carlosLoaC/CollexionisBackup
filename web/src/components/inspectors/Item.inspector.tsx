'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { inventoryApi } from '@collexionis/lib';
import { getActiveActorId, getUserId } from '@/lib/browser';
import { Check, ChevronLeft, ChevronRight, DollarSign, Edit2, Gavel, Shuffle } from 'lucide-react';
import Image from 'next/image';
import { ReactNode, useEffect, useState } from 'react';

interface ItemCopy {
  id: string;
  userCollectionId?: string;
  condition?: string;
  grade?: number;
  acquiredAt?: string;
  purchasePrice?: number;
  location?: string;
  status?: string;
  marketStatus?: {
    exchange?: boolean;
    sale?: boolean;
    auction?: boolean;
  };
}

interface ItemMetadata {
  number?: string;
  name?: string;
  description?: string;
  year?: number;
  manufacturer?: string;
  type?: string;
  attributes?: Record<string, string>;
  tags?: string[];
  rarityCalculated?: string;
}

interface EnhancedInspectorProps {
  itemId?: string;
  itemName?: string;
  itemNumber?: string;
  itemImages?: string[];
  activeUserCollectionId?: string;
  myCopy?: ItemCopy;
  myCopies?: ItemCopy[];
  metadata?: ItemMetadata;
  collection?: {
    id: string;
    name: string;
  };
  marketData?: {
    averagePrice?: number;
    lastSalePrice?: number;
    trend?: 'up' | 'down' | 'stable';
    activeListings?: number;
  };
  stats?: {
    views?: number;
    likes?: number;
    offers?: number;
    completionPercentage?: number;
  };
  marketStatus?: {
    exchange?: boolean;
    sale?: boolean;
    auction?: boolean;
    listingDetails?: Record<string, any>;
  };
  onEditField?: (field: string, value: any) => void;
  onSuggestChange?: (field: string, newValue: any, reason: string) => void;
  onCopyChange?: (copy: ItemCopy, index: number) => void;
  onAddToCollection?: () => void;
  selected?: boolean;
  dailyContent?: ReactNode;
}

export function EnhancedInspectorPanel({
  itemId,
  itemName,
  itemNumber,
  itemImages = [],
  activeUserCollectionId,
  myCopy,
  myCopies,
  metadata,
  collection,
  marketData,
  stats,
  marketStatus = { exchange: false, sale: false, auction: false },
  onAddToCollection,
  onEditField,
  onSuggestChange,
  onCopyChange,
  selected = false,
  dailyContent,
}: EnhancedInspectorProps) {
  const [imageIndex, setImageIndex] = useState(0);
  const [copyIndex, setCopyIndex] = useState(0);
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [activeStatus, setActiveStatus] = useState<string | undefined>(myCopy?.status);

  // Reset image index when item changes
  useEffect(() => {
    setImageIndex(0);
  }, [itemId]);

  useEffect(() => {
    if (!myCopies || myCopies.length === 0) {
      setCopyIndex(0);
      return;
    }

    const normalizedIndex = myCopy
      ? Math.max(
          0,
          myCopies.findIndex((copy) => copy.id === myCopy.id)
        )
      : 0;

    const resolvedIndex = normalizedIndex === -1 ? 0 : normalizedIndex;
    setCopyIndex(resolvedIndex);
    const initialCopy = myCopies[resolvedIndex];
    if (initialCopy) {
      onCopyChange?.(initialCopy, resolvedIndex);
    }
    // onCopyChange intentionally excluded to avoid re-trigger loops when parent recreates the handler
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myCopies, myCopy?.id, itemId]);

  const selectedCopy = myCopies && myCopies.length > 0 ? myCopies[copyIndex] : myCopy;
  const isOwned = !!selectedCopy && selectedCopy.status !== 'InWishlist';
  const hasMultipleCopies = (myCopies?.length || 0) > 1;

  useEffect(() => {
    setActiveStatus(selectedCopy?.status || myCopy?.status);
  }, [selectedCopy?.status, myCopy?.status, itemId]);

  const nextCopy = () => {
    if (!myCopies || myCopies.length === 0) return;
    const next = (copyIndex + 1) % myCopies.length;
    setCopyIndex(next);
    onCopyChange?.(myCopies[next], next);
  };

  const prevCopy = () => {
    if (!myCopies || myCopies.length === 0) return;
    const prev = (copyIndex - 1 + myCopies.length) % myCopies.length;
    setCopyIndex(prev);
    onCopyChange?.(myCopies[prev], prev);
  };

  const nextImage = () => setImageIndex((i) => (i + 1) % itemImages.length);
  const prevImage = () => setImageIndex((i) => (i - 1 + itemImages.length) % itemImages.length);

  const updateItemStatus = async (nextStatus: string) => {
    if (!selectedCopy?.id || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      await inventoryApi.updateInventoryItem(selectedCopy.id, { Status: nextStatus });
      setActiveStatus(nextStatus);
      setSuccessMessage('Estado actualizado');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setError(err?.message || 'Error al actualizar estado');
    } finally {
      setIsLoading(false);
    }
  };

  const addToWishlist = async () => {
    if (isLoading) return;
    const actorId = getActiveActorId() || getUserId();
    if (!actorId || !itemId) {
      setError('Debes iniciar sesión para agregar a wishlist');
      return;
    }
    const resolvedUserCollectionId = selectedCopy?.userCollectionId || activeUserCollectionId;
    setIsLoading(true);
    setError(null);
    try {
      await inventoryApi.addItemToInventory({
        userId: actorId,
        itemId,
        userCollectionId: resolvedUserCollectionId,
        status: 'InWishlist',
      });
      setSuccessMessage('Agregado a wishlist');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setError(err?.message || 'Error al agregar a wishlist');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuggestChange = async (field: string, newValue: any, reason: string) => {
    setIsLoading(true);
    setError(null);
    try {
      await onSuggestChange?.(field, newValue, reason);
      setSuccessMessage('Sugerencia enviada exitosamente');
      setEditingField(null);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Error al enviar sugerencia');
    } finally {
      setIsLoading(false);
    }
  };

  if (!selected) {
    return (
      <Card className="overflow-hidden h-full flex flex-col">
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Colecciona y explora</CardTitle>
        </CardHeader>
        <CardContent className="flex-1 text-sm text-muted-foreground">
          {dailyContent ? (
            dailyContent
          ) : (
            <div className="space-y-2">
              <p>Selecciona un item para ver toda su información</p>
              <ul className="list-disc pl-5 text-xs space-y-1">
                <li>Estado de tu copia</li>
                <li>Valor de mercado</li>
                <li>Rarezas y atributos</li>
                <li>Ofrece en intercambio o venta</li>
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden bg-background">
      {error && (
        <div className="bg-destructive/10 text-destructive text-sm p-3 border-b border-destructive/20">
          {error}
        </div>
      )}
      {successMessage && (
        <div className="bg-green-500/10 text-green-700 text-sm p-3 border-b border-green-500/20">
          ✓ {successMessage}
        </div>
      )}
      <div className="flex-shrink-0 border-b">
        <div className="relative aspect-video w-full overflow-hidden bg-muted">
          {itemImages.length > 0 ? (
            <Image
              src={itemImages[imageIndex]}
              alt={`${itemName} - vista ${imageIndex + 1}`}
              fill
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 33vw"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <div className="text-center">
                <div className="text-4xl mb-2">🎴</div>
                <p className="text-sm">Sin imagen</p>
              </div>
            </div>
          )}

          {hasMultipleCopies && (
            <>
              <div className="absolute inset-y-0 left-0 flex items-center px-2">
                <Button
                  size="icon"
                  variant="outline"
                  className="bg-background/80 backdrop-blur-sm"
                  onClick={prevCopy}
                  disabled={isLoading}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              </div>
              <div className="absolute inset-y-0 right-0 flex items-center px-2">
                <Button
                  size="icon"
                  variant="outline"
                  className="bg-background/80 backdrop-blur-sm"
                  onClick={nextCopy}
                  disabled={isLoading}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <div className="absolute top-3 left-1/2 -translate-x-1/2 text-xs text-white bg-black/60 px-3 py-1 rounded-full">
                Copia {copyIndex + 1} / {myCopies?.length || 1}
              </div>
            </>
          )}

          {itemImages.length > 1 && (
            <>
              <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-between px-2">
                <Button
                  size="icon"
                  variant="outline"
                  className="bg-background/80 backdrop-blur-sm"
                  onClick={prevImage}
                  disabled={isLoading}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  className="bg-background/80 backdrop-blur-sm"
                  onClick={nextImage}
                  disabled={isLoading}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-xs text-white bg-black/50 px-2 py-1 rounded">
                {imageIndex + 1} / {itemImages.length}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="space-y-4 p-4">
          <div>
            {collection && (
              <p className="text-xs text-muted-foreground/70 uppercase tracking-widest mb-1">
                {collection.name}
              </p>
            )}
            {itemNumber ? (
              <>
                <p className="text-xs text-muted-foreground uppercase tracking-widest">
                  #{itemNumber}
                </p>
                <h2 className="text-2xl font-bold">{itemName || 'Sin nombre'}</h2>
              </>
            ) : (
              <h2 className="text-2xl font-bold">{itemName || 'Sin nombre'}</h2>
            )}
          </div>

          {selectedCopy && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Mi Copia</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <EditableField
                  label="Estado de conservación"
                  value={selectedCopy.condition || 'Desconocido'}
                  editing={editingField === 'condition'}
                  onEdit={() => {
                    setEditingField('condition');
                    setEditValue(selectedCopy.condition || '');
                  }}
                  onSave={() => {
                    onEditField?.('condition', editValue);
                    setEditingField(null);
                  }}
                  onSuggest={() =>
                    handleSuggestChange('condition', editValue, 'Usuario sugiere cambio de estado')
                  }
                  editValue={editValue}
                  setEditValue={setEditValue}
                />

                <EditableField
                  label="Fecha de obtención"
                  value={
                    selectedCopy.acquiredAt
                      ? new Date(selectedCopy.acquiredAt).toLocaleDateString()
                      : 'No especificado'
                  }
                  editing={editingField === 'acquiredAt'}
                  onEdit={() => {
                    setEditingField('acquiredAt');
                    setEditValue(selectedCopy.acquiredAt?.split('T')[0] || '');
                  }}
                  onSave={() => {
                    onEditField?.('acquiredAt', editValue);
                    setEditingField(null);
                  }}
                  onSuggest={() =>
                    handleSuggestChange('acquiredAt', editValue, 'Usuario sugiere fecha')
                  }
                  editValue={editValue}
                  setEditValue={setEditValue}
                  type="date"
                />

                <EditableField
                  label="Precio de compra"
                  value={
                    selectedCopy.purchasePrice ? `${selectedCopy.purchasePrice}` : 'No especificado'
                  }
                  editing={editingField === 'purchasePrice'}
                  onEdit={() => {
                    setEditingField('purchasePrice');
                    setEditValue(selectedCopy.purchasePrice?.toString() || '');
                  }}
                  onSave={() => {
                    onEditField?.('purchasePrice', parseFloat(editValue));
                    setEditingField(null);
                  }}
                  onSuggest={() =>
                    handleSuggestChange(
                      'purchasePrice',
                      parseFloat(editValue),
                      'Usuario sugiere precio'
                    )
                  }
                  editValue={editValue}
                  setEditValue={setEditValue}
                  type="number"
                />

                <div className="text-sm">
                  <p className="text-xs text-muted-foreground uppercase">Localización</p>
                  <p className="font-medium">{selectedCopy.location || 'No especificada'}</p>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Mercado</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {marketData && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Precio promedio</p>
                      <p className="text-lg font-bold">{marketData.averagePrice || '-'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Tendencia</p>
                      <p className="text-lg">
                        {marketData.trend === 'up'
                          ? '📈'
                          : marketData.trend === 'down'
                            ? '📉'
                            : '→'}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {marketData.activeListings} listados activos
                  </p>
                </>
              )}

              {isOwned ? (
                <div className="flex flex-col gap-2">
                  <Button
                    variant={activeStatus === 'ForTrade' ? 'default' : 'outline'}
                    className="gap-2 justify-start"
                    onClick={() => updateItemStatus(activeStatus === 'ForTrade' ? 'Active' : 'ForTrade')}
                    disabled={isLoading}
                  >
                    <Shuffle className="h-4 w-4" />
                    Intercambio
                  </Button>
                  <Button
                    variant={activeStatus === 'ForSale' ? 'default' : 'outline'}
                    className="gap-2 justify-start"
                    onClick={() => updateItemStatus(activeStatus === 'ForSale' ? 'Active' : 'ForSale')}
                    disabled={isLoading}
                  >
                    <DollarSign className="h-4 w-4" />
                    Venta
                  </Button>
                  <Button
                    variant={activeStatus === 'ForAuction' ? 'default' : 'outline'}
                    className="gap-2 justify-start"
                    onClick={() => updateItemStatus(activeStatus === 'ForAuction' ? 'Active' : 'ForAuction')}
                    disabled={isLoading}
                  >
                    <Gavel className="h-4 w-4" />
                    Puja
                  </Button>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground space-y-2">
                  <p>Agrega este item a tu colección o guárdalo en wishlist.</p>
                  <div className="flex gap-2">
                    {onAddToCollection && (
                      <Button onClick={onAddToCollection} className="flex-1" variant="default">
                        Agregar
                      </Button>
                    )}
                    <Button onClick={addToWishlist} className="flex-1" variant="outline">
                      Wishlist
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {metadata && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Información</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <EditableField
                  label="Año"
                  value={metadata.year?.toString() || 'Desconocido'}
                  editing={editingField === 'year'}
                  onEdit={() => {
                    setEditingField('year');
                    setEditValue(metadata.year?.toString() || '');
                  }}
                  onSave={() => {
                    onEditField?.('year', parseInt(editValue));
                    setEditingField(null);
                  }}
                  onSuggest={() =>
                    handleSuggestChange('year', parseInt(editValue), 'Usuario sugiere año')
                  }
                  editValue={editValue}
                  setEditValue={setEditValue}
                  type="number"
                />

                <EditableField
                  label="Empresa"
                  value={metadata.manufacturer || 'Desconocida'}
                  editing={editingField === 'manufacturer'}
                  onEdit={() => {
                    setEditingField('manufacturer');
                    setEditValue(metadata.manufacturer || '');
                  }}
                  onSave={() => {
                    onEditField?.('manufacturer', editValue);
                    setEditingField(null);
                  }}
                  onSuggest={() =>
                    handleSuggestChange('manufacturer', editValue, 'Usuario sugiere empresa')
                  }
                  editValue={editValue}
                  setEditValue={setEditValue}
                />

                <EditableField
                  label="Tipo"
                  value={metadata.type || 'No especificado'}
                  editing={editingField === 'type'}
                  onEdit={() => {
                    setEditingField('type');
                    setEditValue(metadata.type || '');
                  }}
                  onSave={() => {
                    onEditField?.('type', editValue);
                    setEditingField(null);
                  }}
                  onSuggest={() => handleSuggestChange('type', editValue, 'Usuario sugiere tipo')}
                  editValue={editValue}
                  setEditValue={setEditValue}
                />

                <EditableField
                  label="Descripción"
                  value={metadata.description || 'Sin descripción'}
                  editing={editingField === 'description'}
                  onEdit={() => {
                    setEditingField('description');
                    setEditValue(metadata.description || '');
                  }}
                  onSave={() => {
                    onEditField?.('description', editValue);
                    setEditingField(null);
                  }}
                  onSuggest={() =>
                    handleSuggestChange('description', editValue, 'Usuario sugiere descripción')
                  }
                  editValue={editValue}
                  setEditValue={setEditValue}
                  textarea
                />
              </CardContent>
            </Card>
          )}

          {stats && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Estadísticas</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Vistas</p>
                    <p className="text-xl font-bold">{stats.views || 0}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Me gusta</p>
                    <p className="text-xl font-bold">{stats.likes || 0}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Ofertas</p>
                    <p className="text-xl font-bold">{stats.offers || 0}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Completitud</p>
                    <p className="text-xl font-bold">{stats.completionPercentage || 0}%</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {!isOwned && onAddToCollection && (
            <Button onClick={onAddToCollection} className="w-full" size="lg">
              Agregar a mi colección
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function EditableField({
  label,
  value,
  editing,
  onEdit,
  onSave,
  onSuggest,
  editValue,
  setEditValue,
  type = 'text',
  textarea = false,
}: {
  label: string;
  value: string;
  editing: boolean;
  onEdit: () => void;
  onSave: () => void;
  onSuggest: () => void;
  editValue: string;
  setEditValue: (v: string) => void;
  type?: string;
  textarea?: boolean;
}) {
  if (editing) {
    return (
      <div>
        <p className="text-xs text-muted-foreground mb-1 uppercase">{label}</p>
        {textarea ? (
          <textarea
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="w-full p-2 border rounded text-sm bg-background"
            rows={3}
          />
        ) : (
          <input
            type={type}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="w-full p-2 border rounded text-sm bg-background"
            autoFocus
          />
        )}
        <div className="flex gap-2 mt-2">
          <Button size="sm" onClick={onSave} className="flex-1">
            <Check className="h-3 w-3 mr-1" />
            Guardar
          </Button>
          <Button size="sm" variant="outline" onClick={onSuggest} className="flex-1">
            Sugerir
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start justify-between gap-2 p-2 rounded hover:bg-muted/50 group">
      <div className="flex-1">
        <p className="text-xs text-muted-foreground uppercase">{label}</p>
        <p className="font-medium text-sm">{value}</p>
      </div>
      <Button
        size="icon"
        variant="ghost"
        className="opacity-0 group-hover:opacity-100 h-6 w-6"
        onClick={onEdit}
      >
        <Edit2 className="h-3 w-3" />
      </Button>
    </div>
  );
}
