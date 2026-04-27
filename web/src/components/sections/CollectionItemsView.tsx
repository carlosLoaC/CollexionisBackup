'use client';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatItemNumber } from '@collexionis/lib';
import { Grid, List, Plus } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useState } from 'react';

interface Item {
  id: string;
  number?: string;
  name?: string;
  description?: string;
  imageUrl?: string;
  copies?: Array<{ id: string; condition: string }>;
}

interface CollectionItemsViewProps {
  items: Item[];
  collectionId: string;
  view?: 'grid' | 'list' | 'checklist';
  onViewChange?: (view: 'grid' | 'list' | 'checklist') => void;
  onAddItemToInventory?: (item: Item) => void;
  completedItemIds?: string[];
  onSelectItem?: (item: Item) => void;
}

export function CollectionItemsView({
  items,
  collectionId,
  view = 'grid',
  onViewChange,
  onAddItemToInventory,
  completedItemIds = [],
  onSelectItem,
}: CollectionItemsViewProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'checklist'>(view);

  // Sincronizar con prop externa
  useEffect(() => {
    setViewMode(view);
  }, [view]);

  const handleViewChange = (newView: 'grid' | 'list' | 'checklist') => {
    setViewMode(newView);
    onViewChange?.(newView);
  };

  const handleAddToInventory = (item: Item) => {
    onAddItemToInventory?.(item);
  };

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center">
        <p className="text-muted-foreground">No hay items en esta colección</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* View Controls */}
      <div className="flex items-center gap-2 border-b pb-4">
        <Button
          variant={viewMode === 'grid' ? 'default' : 'outline'}
          size="sm"
          onClick={() => handleViewChange('grid')}
        >
          <Grid className="h-4 w-4" />
        </Button>
        <Button
          variant={viewMode === 'list' ? 'default' : 'outline'}
          size="sm"
          onClick={() => handleViewChange('list')}
        >
          <List className="h-4 w-4" />
        </Button>
        <Button
          variant={viewMode === 'checklist' ? 'default' : 'outline'}
          size="sm"
          onClick={() => handleViewChange('checklist')}
        >
          ☑️
        </Button>
      </div>

      {/* Grid View */}
      {viewMode === 'grid' && (
        <div
          key="grid-view"
          className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
        >
          {items.map((item) => {
            const copiesCount = item.copies?.length || 0;
            const hasItem = copiesCount > 0 || completedItemIds.includes(item.id);
            return (
              <Card
                key={item.id}
                className={`group overflow-hidden transition-all hover:shadow-lg ${
                  hasItem ? 'bg-green-50 ring-2 ring-green-500' : 'bg-muted'
                }`}
                onClick={() => onSelectItem?.(item)}
              >
                {/* Image */}
                {item.imageUrl ? (
                  <div className="relative h-40 w-full overflow-hidden bg-muted">
                    <Image
                      src={item.imageUrl}
                      alt={item.name || `Item ${item.number}`}
                      fill
                      className={`object-cover ${hasItem ? '' : 'grayscale opacity-60'}`}
                    />
                  </div>
                ) : (
                  <div className="flex h-40 w-full items-center justify-center bg-muted">
                    <span className="text-2xl font-bold text-muted-foreground">
                      {formatItemNumber(item.number)}
                    </span>
                  </div>
                )}

                {/* Info */}
                <div className="p-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold line-clamp-1">
                      #{formatItemNumber(item.number)}
                    </p>
                    <span
                      className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full text-[10px] font-bold ring-1 ring-white/20 ${
                        copiesCount > 0
                          ? 'bg-slate-900 text-white'
                          : 'bg-white/80 text-muted-foreground'
                      }`}
                    >
                      {copiesCount}
                    </span>
                  </div>
                  {item.name && (
                    <p className="text-xs text-muted-foreground line-clamp-1">{item.name}</p>
                  )}
                </div>

                {/* Add Button */}
                <div className="absolute bottom-0 left-0 right-0 translate-y-full p-2 opacity-0 transition-all group-hover:translate-y-0 group-hover:opacity-100 bg-black/80">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full text-white hover:bg-white/20"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddToInventory(item);
                    }}
                  >
                    <Plus className="mr-1 h-3 w-3" />
                    Agregar
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* List View */}
      {viewMode === 'list' && (
        <div key="list-view" className="space-y-2">
          {items.map((item) => {
            const copiesCount = item.copies?.length || 0;
            const hasItem = copiesCount > 0 || completedItemIds.includes(item.id);
            return (
              <Card
                key={item.id}
                className={`flex items-center justify-between p-3 ${
                  hasItem ? 'bg-green-50' : 'bg-muted/30'
                }`}
                onClick={() => onSelectItem?.(item)}
              >
                <div className="flex-1">
                  <p className="font-semibold">
                    #{formatItemNumber(item.number)} {item.name ? `- ${item.name}` : ''}
                  </p>
                  {item.description && (
                    <p className="text-sm text-muted-foreground">{item.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 mr-2">
                  <span
                    className={`inline-flex h-7 min-w-[1.6rem] items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-white/20 ${
                      copiesCount > 0
                        ? 'bg-slate-900 text-white'
                        : 'bg-white/80 text-muted-foreground'
                    }`}
                  >
                    {copiesCount}
                  </span>
                  {hasItem && (
                    <span className="text-sm font-semibold text-green-600">✓ Tienes</span>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddToInventory(item);
                  }}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      {/* Checklist View */}
      {viewMode === 'checklist' && (
        <div
          key="checklist-view"
          className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
        >
          {items.map((item) => {
            const copiesCount = item.copies?.length || 0;
            const hasItem = copiesCount > 0 || completedItemIds.includes(item.id);
            return (
              <div
                key={item.id}
                className={`flex flex-col items-center gap-2 rounded-lg p-3 transition-all ${
                  hasItem ? 'bg-green-100 ring-2 ring-green-500' : 'bg-muted hover:bg-muted/80'
                }`}
                onClick={() => onSelectItem?.(item)}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-background text-lg font-bold">
                  {formatItemNumber(item.number)}
                </div>
                <p className="text-xs text-center font-medium">
                  {item.name ? item.name.split(' ')[0] : 'Item'}
                </p>
                <span
                  className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full text-[10px] font-bold ring-1 ring-white/20 ${
                    copiesCount > 0
                      ? 'bg-slate-900 text-white'
                      : 'bg-white/80 text-muted-foreground'
                  }`}
                >
                  {copiesCount}
                </span>
                {hasItem ? (
                  <span className="text-xl">✓</span>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-1"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddToInventory(item);
                    }}
                  >
                    <Plus className="h-3 w-3" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
