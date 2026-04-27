'use client';

import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';

interface CollectorInspectorProps {
  asideOpen: boolean;
  onToggle: (open: boolean) => void;
}

export function CollectorInspector({ asideOpen, onToggle }: CollectorInspectorProps) {
  return (
    <aside className="w-[24rem] bg-card/60 backdrop-blur-sm flex-shrink-0 transition-all duration-300 overflow-y-auto hidden xl:block">
      <div className="p-4 h-full flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Información Extendida</h3>
          <Button variant="ghost" size="sm" onClick={() => onToggle(!asideOpen)}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Panel de misión del coleccionista</p>
          <div className="rounded-lg bg-background/20 p-3 text-sm text-muted-foreground">
            Gestiona tus colecciones, inventario y vitrina. Selecciona un ítem o colección para ver detalles aquí.
          </div>
        </div>
      </div>
    </aside>
  );
}
