import { governanceApi, inventoryApi, profileApi, tradingApi, wikiApi } from '@collexionis/lib';
import { getProfileLocalFirst } from '@/utils/profile-local-first';
import { localFirst } from '@/utils/local-first-cache';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fetchAllServicesHealth } from '@/utils/service-health';

type OrgSummary = {
  collections: number;
  items: number;
  offers: number;
  transactions: number;
  wikiSuggestions: number;
  governanceSuggestions: number;
  votingFeed: number;
  unreadNotifications: number;
  marketplaceOffers: number;
  servicesUp: number;
  servicesTotal: number;
};

export default function OrgProfileScreen() {
  const palette = useThemePalette();
  const { user, actorId, authUserId } = useAuth();
  const { unreadCount } = useNotifications();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [organizationName, setOrganizationName] = useState<string>('Organizacion');
  const [settings, setSettings] = useState<{ language: string; theme: string; currency: string }>({
    language: 'es',
    theme: 'DARK',
    currency: 'USD',
  });
  const [summary, setSummary] = useState<OrgSummary>({
    collections: 0,
    items: 0,
    offers: 0,
    transactions: 0,
    wikiSuggestions: 0,
    governanceSuggestions: 0,
    votingFeed: 0,
    unreadNotifications: 0,
    marketplaceOffers: 0,
    servicesUp: 0,
    servicesTotal: 0,
  });

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    const resolvedAuthUserId = authUserId || user?.id;

    if (!resolvedAuthUserId) {
      setLoading(false);
      return;
    }

    try {
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);

      const me = await getProfileLocalFirst(resolvedAuthUserId, { force: mode === 'refresh' });
      const orgId = me?.actor?.organizationId || null;
      setOrganizationId(orgId);
      setOrganizationName(
        me?.actor?.organization?.publicName ||
        me?.actor?.organization?.legalName ||
        me?.displayName ||
        me?.username ||
        user?.email ||
        'Organizacion'
      );

      if (!orgId) {
        setSummary({
          collections: 0,
          items: 0,
          offers: 0,
          transactions: 0,
          wikiSuggestions: 0,
          governanceSuggestions: 0,
          votingFeed: 0,
          unreadNotifications: 0,
          marketplaceOffers: 0,
          servicesUp: 0,
          servicesTotal: 0,
        });
        return;
      }

      const [orgSettings, collectionsRaw, itemsRaw, offersRaw, txRaw, wikiRaw, governanceRaw, votingFeedRaw, marketStatsRaw, serviceHealth] = await Promise.all([
        localFirst<any>({
          key: `@profile/orgSettings:${orgId}`,
          fetcher: () => profileApi.getOrganizationSettings(orgId),
          staleMs: 30 * 60_000,
          force: mode === 'refresh',
        }).catch(() => null),
        localFirst<any>({
          key: `@inventory/myCollections:${actorId || 'anon'}`,
          fetcher: () => inventoryApi.getMyCollections(actorId || undefined, 1, 120),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
        localFirst<any>({
          key: `@inventory/myItems:${actorId || 'anon'}`,
          fetcher: () => inventoryApi.getMyItems(actorId || undefined, 1, 120),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
        localFirst<any[]>({
          key: `@trading/myOffers:${actorId || 'anon'}`,
          fetcher: () => tradingApi.getMyOffersModel(actorId || undefined, 1, 120),
          staleMs: 5 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any[]>({
          key: `@trading/myTransactions:${actorId || 'anon'}`,
          fetcher: () => tradingApi.getMyTransactionsModel(actorId || undefined) as Promise<any[]>,
          staleMs: 5 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any>({
          key: `@wiki/adminSuggestions:120`,
          fetcher: () => wikiApi.getAdminSuggestions({ page: 1, limit: 120 }),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
        localFirst<any[]>({
          key: `@governance/suggestions:global`,
          fetcher: () => governanceApi.listSuggestions() as Promise<any[]>,
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any[]>({
          key: `@governance/myVotingFeed:${actorId || 'anon'}`,
          fetcher: () => governanceApi.listMyVotingFeed() as Promise<any[]>,
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any>({
          key: `@trading/marketplaceStats:global`,
          fetcher: () => tradingApi.getMarketplaceStats(),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ totalOffers: 0 })),
        fetchAllServicesHealth().catch(() => []),
      ]);

      if (orgSettings) {
        setSettings({
          language: orgSettings.language || 'es',
          theme: orgSettings.theme || 'DARK',
          currency: orgSettings.preferredCurrency || 'USD',
        });
      }

      const collections = Array.isArray(collectionsRaw)
        ? collectionsRaw
        : (Array.isArray((collectionsRaw as any)?.items) ? (collectionsRaw as any).items : []);

      const items = Array.isArray(itemsRaw)
        ? itemsRaw
        : (Array.isArray((itemsRaw as any)?.items) ? (itemsRaw as any).items : []);

      const offers = Array.isArray(offersRaw) ? offersRaw : [];

      const transactions = Array.isArray(txRaw) ? txRaw : [];
      const wikiSuggestions = Array.isArray((wikiRaw as any)?.items) ? (wikiRaw as any).items : [];
      const governanceSuggestions = Array.isArray(governanceRaw) ? governanceRaw : [];
      const votingFeed = Array.isArray(votingFeedRaw) ? votingFeedRaw : [];
      const healthyServices = Array.isArray(serviceHealth) ? serviceHealth.filter((entry) => entry.status === 'ok').length : 0;
      const totalServices = Array.isArray(serviceHealth) ? serviceHealth.length : 0;

      setSummary({
        collections: collections.length,
        items: items.length,
        offers: offers.length,
        transactions: transactions.length,
        wikiSuggestions: wikiSuggestions.length,
        governanceSuggestions: governanceSuggestions.length,
        votingFeed: votingFeed.length,
        unreadNotifications: unreadCount,
        marketplaceOffers: Number((marketStatsRaw as any)?.totalOffers || 0),
        servicesUp: healthyServices,
        servicesTotal: totalServices,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar perfil de organizacion');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorId, authUserId, user?.email, user?.id]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.OrgProfile" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {!organizationId ? (
        <ThemedText style={[styles.message, { color: palette.textSecondary }]}>Este usuario no tiene una organizacion vinculada.</ThemedText>
      ) : (
        <>
          <View style={[styles.header, { borderColor: palette.steelGray, backgroundColor: `${palette.card}66` }]}>
            <ThemedText style={[styles.headerTitle, { color: palette.ivoryWhite }]}>{organizationName}</ThemedText>
            <ThemedText style={[styles.headerSubtitle, { color: palette.textSecondary }]}>Perfil operativo con datos reales de API</ThemedText>
          </View>

          <View style={[styles.section, { borderColor: palette.steelGray, backgroundColor: `${palette.card}33` }]}>
            <ThemedText style={[styles.sectionTitle, { color: palette.ivoryWhite }]}>Preferencias de Organizacion</ThemedText>
            <Row label="Idioma" value={settings.language.toUpperCase()} palette={palette} />
            <Row label="Tema" value={settings.theme.toUpperCase()} palette={palette} />
            <Row label="Moneda" value={settings.currency.toUpperCase()} palette={palette} />
          </View>

          <View style={styles.metricsList}>
            <Row label="Colecciones" value={String(summary.collections)} palette={palette} />
            <Row label="Items" value={String(summary.items)} palette={palette} />
            <Row label="Ofertas" value={String(summary.offers)} palette={palette} />
            <Row label="Transacciones" value={String(summary.transactions)} palette={palette} />
            <Row label="Sugerencias Wiki" value={String(summary.wikiSuggestions)} palette={palette} />
            <Row label="Sugerencias Governance" value={String(summary.governanceSuggestions)} palette={palette} />
            <Row label="Mi Feed de Votacion" value={String(summary.votingFeed)} palette={palette} />
            <Row label="Notificaciones sin leer" value={String(summary.unreadNotifications)} palette={palette} />
            <Row label="Marketplace Ofertas" value={String(summary.marketplaceOffers)} palette={palette} />
            <Row label="Servicios Arriba" value={`${summary.servicesUp}/${summary.servicesTotal}`} palette={palette} />
          </View>
        </>
      )}
    </ApiDataTab>
  );
}

function Row({ label, value, palette }: { label: string; value: string; palette: ReturnType<typeof useThemePalette> }) {
  return (
    <View style={[styles.row, { borderColor: palette.steelGray }]}>
      <ThemedText style={[styles.rowLabel, { color: palette.textSecondary }]}>{label}</ThemedText>
      <ThemedText style={[styles.rowValue, { color: palette.ivoryWhite }]}>{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  message: {
    fontSize: 13,
    fontWeight: '500',
  },
  header: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 4,
  },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  headerSubtitle: { fontSize: 12 },
  section: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 2,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  metricsList: {
    gap: 2,
  },
  row: {
    borderBottomWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLabel: {
    fontSize: 13,
  },
  rowValue: {
    fontSize: 18,
    fontWeight: '700',
  },
});
