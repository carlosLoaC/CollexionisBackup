'use client';

import { Button } from '@/components/ui/button';
import { SearchResult } from '@collexionis/lib';
import { Plus } from 'lucide-react';
import Image from 'next/image';

export interface ItemSearchResultProps {
  result: SearchResult;
  onAdd?: (itemId: string) => Promise<void> | void;
  onSelect?: (itemId: string) => void;
  isLoading?: boolean;
}

export function ItemSearchResult({
  result,
  onAdd,
  onSelect,
  isLoading = false,
}: ItemSearchResultProps) {
  const itemData = result.data as any;

  return (
    <div
      onClick={() => onSelect?.(result.id)}
      className="group flex items-center gap-3 rounded-lg border border-border p-3 transition-all hover:bg-accent hover:shadow-md cursor-pointer"
    >
      {/* Imagen */}
      {result.imageUrl ? (
        <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-md">
          <Image
            src={result.imageUrl}
            alt={result.name}
            fill
            className="object-cover"
          />
        </div>
      ) : (
        <div className="h-16 w-16 flex-shrink-0 rounded-md bg-muted flex items-center justify-center">
          <span className="text-xs font-semibold text-muted-foreground">
            {itemData?.number ? `#${itemData.number}` : 'IMG'}
          </span>
        </div>
      )}

      {/* Info */}
      <div className="flex-1 min-w-0">
        <h3 className="font-semibold text-sm line-clamp-1">{result.name}</h3>
        <p className="text-xs text-muted-foreground line-clamp-1">
          {result.context || 'Sin colección'}
        </p>
        {result.description && (
          <p className="text-xs text-muted-foreground/60 line-clamp-1 mt-1">
            {result.description}
          </p>
        )}
      </div>

      {/* Botón Add */}
      {onAdd && (
        <Button
          size="sm"
          variant="outline"
          onClick={(e) => {
            e.stopPropagation();
            onAdd(result.id);
          }}
          disabled={isLoading}
          className="gap-1 flex-shrink-0"
        >
          <Plus className="h-3 w-3" />
          <span className="hidden sm:inline">Agregar</span>
        </Button>
      )}
    </div>
  );
}
