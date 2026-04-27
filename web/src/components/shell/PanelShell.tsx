'use client';

import {
    CollectionInspector,
    CommerceInspector,
    CompanyInspector,
    MiShowcaseCollectionInspector,
    MiShowcaseItemInspector,
    MyCollectionInspector,
    MyCollectionsInspector,
    MyItemInspector,
    OfferInspector,
    PublicShowcaseCollectionInspector,
    PublicShowcaseItemInspector,
    SellerInspector,
    SystemInspector,
} from '@/components/inspectors';
import { useI18n } from '@/contexts/I18nProvider';
import { CollectorMenu } from '@/components/shell/CollectorSidebar.menu';
import { CommerceSidebarMenu } from '@/components/shell/CommerceSidebar.menu';
import { CompanySidebarMenu } from '@/components/shell/CompanySidebar.menu';
import { PanelHeader } from '@/components/shell/Panel.header';
import { SellerSidebarMenu } from '@/components/shell/SellerSidebar.menu';
import { SystemSidebarMenu } from '@/components/shell/SystemSidebar.menu';
import { InspectorProvider, useInspector, type InspectorData } from '@/contexts/InspectorContext';
import { useAuth } from '@/hooks/useAuth';
import { getBetaRedirectPathByRole } from '@/utils/auth-utils';
import { cn } from '@/utils/utils';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';

type SidebarComponent = (props: { open: boolean }) => ReactNode;

type Role = 'COLLECTOR' | 'SELLER' | 'COMMERCE' | 'COMPANY' | 'SYSTEM' | 'ADMIN' | string;

function resolveRole(rawRole: unknown): Role {
  return String(rawRole || '').toUpperCase();
}

function resolveSidebar(role: Role): SidebarComponent {
  switch (role) {
    case 'COLLECTOR':
      return CollectorMenu;
    case 'SELLER':
      return SellerSidebarMenu;
    case 'COMMERCE':
      return CommerceSidebarMenu;
    case 'COMPANY':
      return CompanySidebarMenu;
    case 'SYSTEM':
    case 'ADMIN':
      return SystemSidebarMenu;
    default:
      return CollectorMenu;
  }
}

function resolveStaticInspector(role: Role): ReactNode | null {
  switch (role) {
    case 'SELLER':
      return <SellerInspector />;
    case 'COMMERCE':
      return <CommerceInspector />;
    case 'COMPANY':
      return <CompanyInspector />;
    case 'SYSTEM':
    case 'ADMIN':
      return <SystemInspector />;
    default:
      return null;
  }
}

function renderCollectorInspector(data: InspectorData | null, t: (key: string) => string) {
  if (!data?.kind) {
    return <MyCollectionsInspector metrics={data?.overviewMetrics} />;
  }

  switch (data.kind) {
    case 'my-collection':
      return (
        <MyCollectionInspector
          userCollectionId={data.userCollectionId}
          collectionId={data.collection?.id}
          name={data.collection?.name}
          nickname={data.nickname}
          imageUrl={data.imageUrl}
          year={data.collection?.year}
          manufacturer={data.collection?.manufacturer}
          rarity={data.collection?.rarity}
          completionPercentage={data.stats?.completionPercentage}
          ownedItemsCount={data.stats?.ownedItemsCount}
          totalItemsCount={data.stats?.totalItemsCount}
          copiesCount={data.stats?.totalCopies}
          userItems={data.userItems}
          activeCopyIndex={data.activeCopyIndex}
          marketStatus={data.marketStatus}
          valueSummary={data.valueSummary}
          description={data.description}
        />
      );
    case 'collections-overview':
      return <MyCollectionsInspector metrics={data.overviewMetrics} />;
    case 'collection':
      return (
        <CollectionInspector
          collection={{
            id: data.collection?.id || '',
            name: data.collection?.name || 'Colección',
            description: data.description,
            imageUrl: data.imageUrl,
            itemsCount: data.collection?.itemsCount,
            year: data.collection?.year,
            manufacturer: data.collection?.manufacturer,
            userCollectionId: data.userCollectionId,
          }}
          selected
        />
      );
    case 'collection-template':
      return (
        <CollectionInspector
          collection={{
            id: data.collection?.id || '',
            name: data.collection?.name || 'Colección',
            description: data.description,
            imageUrl: data.imageUrl,
            itemsCount: data.collection?.itemsCount,
            year: data.collection?.year,
            manufacturer: data.collection?.manufacturer,
          }}
          selected
        />
      );
    case 'item': {
      const activeIndex = data.activeCopyIndex ?? 0;
      const activeCopy = data.userItems?.[activeIndex];
      return (
        <MyItemInspector
          itemId={data.id}
          userItemId={activeCopy?.id}
          itemName={data.name}
          itemNumber={data.number}
          nickname={activeCopy?.nickname}
          imageUrl={data.imageUrl}
          rarity={data.rarity}
          collectionName={data.collection?.name}
          description={data.description}
          userItems={data.userItems}
          activeCopyIndex={activeIndex}
          condition={activeCopy?.condition}
          status={activeCopy?.status as string | undefined}
          currentValue={data.market?.averagePrice}
          valueSummary={{
            marketMin: data.market?.minPrice,
            marketAvg: data.market?.averagePrice,
            marketMax: data.market?.maxPrice,
            estimatedValue: data.market?.averagePrice,
          }}
        />
      );
    }
    case 'offers':
      if (!data.userItemId) {
        return <div className="p-4 text-sm text-muted-foreground">{t('panel.noOfferItem')}</div>;
      }
      return (
        <OfferInspector
          userItemId={data.userItemId}
          itemName={data.name}
          itemNumber={data.number}
          itemImageUrl={data.imageUrl}
        />
      );
    case 'showcase-item':
      return (
        <MiShowcaseItemInspector
          name={data.name}
          imageUrl={data.imageUrl}
          collectionName={data.collection?.name}
          itemNumber={data.number}
          status={data.marketType}
          matchLevel={data.matchLevel}
          exchangeOptions={data.exchangeOptions}
          chainCandidates={data.chainCandidates}
        />
      );
    case 'public-showcase-item':
      return (
        <PublicShowcaseItemInspector
          ownerId={data.ownerId}
          listingId={data.userItemId || data.userItemVersionId}
          listingType={data.listingType}
          askingPrice={data.askingPrice}
          purchasePrice={data.purchasePrice}
          currency={data.currency}
          condition={data.condition}
          acquisitionType={data.acquisitionType}
          location={data.location}
          storageReference={data.storageReference}
          notes={data.notes}
          specialCharacteristics={data.specialCharacteristics}
          description={data.description}
          marketMinPrice={data.market?.minPrice}
          marketAvgPrice={data.market?.averagePrice}
          marketMaxPrice={data.market?.maxPrice}
          attributes={data.attributes}
          name={data.name}
          imageUrl={data.imageUrl}
          collectionName={data.collection?.name}
          itemNumber={data.number}
          status={data.marketType}
          matchLevel={data.matchLevel}
          exchangeOptions={data.exchangeOptions}
          chainCandidates={data.chainCandidates}
        />
      );
    case 'showcase-collection':
      return (
        <MiShowcaseCollectionInspector
          name={data.name}
          imageUrl={data.imageUrl}
          collectionTagName={data.collection?.manufacturer}
          status={data.marketType}
          matchLevel={data.matchLevel}
          exchangeOptions={data.exchangeOptions}
          chainCandidates={data.chainCandidates}
        />
      );
    case 'public-showcase-collection':
      return (
        <PublicShowcaseCollectionInspector
          ownerId={data.ownerId}
          listingId={data.userCollectionId}
          askingPrice={data.askingPrice}
          purchasePrice={data.purchasePrice}
          currency={data.currency}
          condition={data.condition}
          acquisitionType={data.acquisitionType}
          location={data.location}
          storageReference={data.storageReference}
          notes={data.notes}
          specialCharacteristics={data.specialCharacteristics}
          description={data.description}
          marketMinPrice={data.market?.minPrice}
          marketAvgPrice={data.market?.averagePrice}
          marketMaxPrice={data.market?.maxPrice}
          attributes={data.attributes}
          name={data.name}
          imageUrl={data.imageUrl}
          collectionTagName={data.collection?.manufacturer}
          status={data.marketType}
          matchLevel={data.matchLevel}
          exchangeOptions={data.exchangeOptions}
          chainCandidates={data.chainCandidates}
        />
      );
    default:
      return (
        <div className="h-full flex items-center justify-center px-4 text-sm text-muted-foreground">
          {t('panel.unsupportedSelection')}
        </div>
      );
  }
}

function PanelShellContent(props: {
  children: ReactNode;
  Sidebar: SidebarComponent;
  role: Role;
  requiredRole?: string;
  inspector?: ReactNode;
  sidebarOpen: boolean;
  onToggleSidebar: (open: boolean) => void;
}) {
  const { children, Sidebar, role, requiredRole, inspector, sidebarOpen, onToggleSidebar } = props;

  const router = useRouter();
  const { t } = useI18n();
  const { inspectorData } = useInspector();

  const resolvedInspector = useMemo(() => {
    if (inspector !== undefined) return inspector;
    if (role === 'COLLECTOR') return renderCollectorInspector(inspectorData, t);
    return resolveStaticInspector(role);
  }, [inspector, inspectorData, role, t]);

  useEffect(() => {
    if (!requiredRole) return;
    if (resolveRole(role) === resolveRole(requiredRole)) return;
    router.replace(getBetaRedirectPathByRole(role));
  }, [requiredRole, role, router]);

  return (
    <div className="relative flex-1 min-h-0 flex overflow-hidden bg-card/35">
      <aside
        className={cn(
          'absolute inset-y-0 left-0 z-30 w-64 bg-background/90 backdrop-blur-md flex-shrink-0 overflow-hidden border-r border-border/15 transition-transform duration-300 ease-out',
          'lg:relative lg:inset-auto lg:z-auto lg:bg-background/5 lg:transition-[width,margin,transform]',
          sidebarOpen ? 'translate-x-0 lg:w-64' : '-translate-x-full lg:translate-x-0 lg:w-0 lg:-ml-64'
        )}
      >
        <div className="relative h-full w-64">
          {sidebarOpen ? (
            <div
              className="pointer-events-none absolute right-0 top-0 h-full w-px bg-gradient-to-b from-transparent via-border/40 to-transparent"
              aria-hidden="true"
            />
          ) : null}
          <div
            className="pointer-events-none absolute right-0 top-0 h-full w-8 bg-gradient-to-r from-transparent via-background/10 to-background/0"
            aria-hidden="true"
          />
          <Sidebar open={sidebarOpen} />
        </div>
      </aside>

      {sidebarOpen ? (
        <button
          type="button"
          className="absolute inset-0 z-20 bg-black/45 lg:hidden"
          onClick={() => onToggleSidebar(false)}
          aria-label={t('panel.closeSidebar')}
        />
      ) : null}

      <main className="relative flex-1 min-h-0 min-w-0 overflow-y-auto bg-background/5">
        <div
          className="pointer-events-none absolute left-0 top-0 h-full w-10 bg-gradient-to-r from-background/15 to-transparent"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute right-0 top-0 h-full w-10 bg-gradient-to-l from-background/15 to-transparent"
          aria-hidden="true"
        />
        {children}
      </main>

      {resolvedInspector ? (
        <aside className="relative w-[340px] xl:w-[380px] bg-background/5 backdrop-blur-md flex-shrink-0 overflow-y-auto hidden lg:block border-l border-border/15">
          <div
            className="pointer-events-none absolute left-0 top-0 h-full w-px bg-gradient-to-b from-transparent via-border/40 to-transparent"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute left-0 top-0 h-full w-10 bg-gradient-to-l from-background/10 to-transparent"
            aria-hidden="true"
          />
          {resolvedInspector}
        </aside>
      ) : null}
    </div>
  );
}

export function PanelShell(props: {
  children: ReactNode;
  requiredRole?: string;
  Sidebar?: SidebarComponent;
  inspector?: ReactNode;
}) {
  const { children, requiredRole, inspector } = props;

  const router = useRouter();
  const { user, loading: authLoading, signOut } = useAuth();

  const role = resolveRole(user?.role || user?.type);
  const Sidebar = props.Sidebar ?? resolveSidebar(role);

  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace('/beta');
  }, [authLoading, router, user]);

  const handleLogout = () => {
    signOut();
    router.replace('/beta');
  };

  if (authLoading || !user) {
    return (
      <div className="relative h-screen flex flex-col bg-transparent text-foreground">
        <div
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            backgroundImage: `
              radial-gradient(900px 520px at 16% 12%, hsl(var(--cx-primary) / 0.08), transparent 60%),
              radial-gradient(800px 480px at 86% 22%, hsl(var(--cx-accent) / 0.08), transparent 60%)
            `,
          }}
        />
        <PanelHeader
          user={undefined}
          sidebarOpen={true}
          onToggleSidebar={() => {}}
          onLogout={() => {}}
        />
        <div className="flex-1 relative">
          <div className="absolute inset-0 flex items-center justify-center bg-background/70 z-10">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <InspectorProvider>
      <div className="relative h-screen flex flex-col bg-transparent text-foreground">
        <div
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            backgroundImage: `
              radial-gradient(900px 520px at 16% 12%, hsl(var(--cx-primary) / 0.08), transparent 60%),
              radial-gradient(800px 480px at 86% 22%, hsl(var(--cx-accent) / 0.08), transparent 60%)
            `,
          }}
        />

        <PanelHeader
          user={user ?? undefined}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={setSidebarOpen}
          onLogout={handleLogout}
        />

        <PanelShellContent
          role={role}
          requiredRole={requiredRole}
          Sidebar={Sidebar}
          inspector={inspector}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={setSidebarOpen}
        >
          {children}
        </PanelShellContent>
      </div>
    </InspectorProvider>
  );
}
