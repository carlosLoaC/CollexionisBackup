import { Colors } from '@/constants/globals';
import { MyClanMembership, socialApi } from '@collexionis/lib';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function Screen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [myClan, setMyClan] = useState<MyClanMembership | null>(null);
  const clansWelcome = useTabWelcomeContent('Clans');

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    try {
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);

      const clan = await socialApi.getMyClan().catch(() => null);
      setMyClan(clan && typeof clan === 'object' ? clan : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar clan');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const clanView = useMemo(() => {
    if (!myClan?.clan) return null;
    const name = String(myClan.clan.name || 'Mi Clan');
    const members = Number(myClan.clan.membersCount || 0);
    const role = String(myClan.role || 'Miembro');
    const description = String(myClan.clan.description || '').trim();
    return { name, members, role, description };
  }, [myClan]);

  return (
    <ApiDataTab
      title="menu.items.Clans"
      loading={loading}
      refreshing={refreshing}
      error={error}
      onRefresh={() => void load('refresh')}
      contentContainerStyle={{
        paddingHorizontal: clanView ? 16 : 0,
      }}
    >
      {clanView ? (
        <View style={styles.card}>
          <ThemedText style={styles.title}>{clanView.name}</ThemedText>
          <ThemedText style={styles.subtitle}>Rol: {clanView.role}</ThemedText>
          <ThemedText style={styles.subtitle}>Miembros: {clanView.members}</ThemedText>
          {clanView.description ? (
            <ThemedText style={styles.description}>{clanView.description}</ThemedText>
          ) : null}
        </View>
      ) : (
        <TabWelcome content={clansWelcome} />
      )}
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: Colors.petrolio.steelGray, borderRadius: 12, padding: 12, gap: 6 },
  title: { fontWeight: '700' },
  subtitle: { opacity: 0.85, fontSize: 12 },
  description: { opacity: 0.82, fontSize: 12, marginTop: 6 },
});
