import { brandFont } from '@/components/shell/brand-font';
import { Card } from '@/components/ui/card';
import { Activity, Crown, Globe2, Rocket, Shield, TrendingUp } from 'lucide-react';

interface MyCollectionsInspectorProps {
  metrics?: {
    totalCollections: number;
    completionGlobal: number;
    mostComplete?: string;
    newest?: string;
    oldest?: string;
    leastComplete?: string;
    mostValuable?: string;
    rarest?: string;
    globalValue?: number;
  };
}

const StatTile = ({ label, value }: { label: string | number; value: string | number }) => (
  <div className="rounded-lg border border-border/25 bg-background/10 p-3">
    <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
    <p className="text-xl font-semibold text-foreground mt-1">{value}</p>
  </div>
);

export function MyCollectionsInspector({ metrics }: MyCollectionsInspectorProps) {
  const hasData = !!metrics;

  return (
    <div className="h-full overflow-y-auto no-scrollbar text-foreground p-5 space-y-5">
      <div className="flex items-center gap-3">
        <div className="h-10 w-1 bg-gradient-to-b from-accent/60 to-accent/30" />
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Misión Coleccionista</p>
          <h2 className={[brandFont.className, 'text-2xl font-semibold leading-tight'].join(' ')}>
            Panel de Control
          </h2>
        </div>
      </div>

      {!hasData ? (
        <div className="rounded-lg border border-border/25 bg-background/10 p-4 text-sm text-muted-foreground">
          Sin datos aún. Agrega tus primeras colecciones para ver tus métricas estratégicas.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <StatTile label="Colecciones" value={metrics.totalCollections} />
            <StatTile label="Completitud" value={`${Math.round(metrics.completionGlobal)}%`} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Card className="bg-background/10 border border-border/25 p-4 shadow-none">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Rocket className="h-4 w-4" />
                <p className="text-xs uppercase tracking-[0.2em]">Más completa</p>
              </div>
              <p className="text-lg font-semibold text-foreground mt-1">{metrics.mostComplete || '—'}</p>
            </Card>
            <Card className="bg-background/10 border border-border/25 p-4 shadow-none">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Shield className="h-4 w-4" />
                <p className="text-xs uppercase tracking-[0.2em]">Menos completa</p>
              </div>
              <p className="text-lg font-semibold text-foreground mt-1">{metrics.leastComplete || '—'}</p>
            </Card>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Card className="bg-background/10 border border-border/25 p-4 shadow-none">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Crown className="h-4 w-4" />
                <p className="text-xs uppercase tracking-[0.2em]">Más valiosa</p>
              </div>
              <p className="text-lg font-semibold text-foreground mt-1">{metrics.mostValuable || '—'}</p>
            </Card>
            <Card className="bg-background/10 border border-border/25 p-4 shadow-none">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Globe2 className="h-4 w-4" />
                <p className="text-xs uppercase tracking-[0.2em]">Más rara</p>
              </div>
              <p className="text-lg font-semibold text-foreground mt-1">{metrics.rarest || '—'}</p>
            </Card>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Card className="bg-background/10 border border-border/25 p-4 shadow-none">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Activity className="h-4 w-4" />
                <p className="text-xs uppercase tracking-[0.2em]">Más nueva</p>
              </div>
              <p className="text-lg font-semibold text-foreground mt-1">{metrics.newest || '—'}</p>
            </Card>
            <Card className="bg-background/10 border border-border/25 p-4 shadow-none">
              <div className="flex items-center gap-2 text-muted-foreground">
                <TrendingUp className="h-4 w-4" />
                <p className="text-xs uppercase tracking-[0.2em]">Más antigua</p>
              </div>
              <p className="text-lg font-semibold text-foreground mt-1">{metrics.oldest || '—'}</p>
            </Card>
          </div>

          <Card className="bg-background/10 border border-border/25 p-4 shadow-none">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Valor global estimado</p>
            <p className="text-3xl font-bold text-foreground mt-1">
              {metrics.globalValue !== undefined ? `$${metrics.globalValue.toLocaleString()}` : '—'}
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
