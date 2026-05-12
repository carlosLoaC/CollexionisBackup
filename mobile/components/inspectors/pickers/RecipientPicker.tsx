/**
 * RecipientPicker
 * Single-recipient picker for gifts. Per master plan rule:
 *   "siempre a un único usuario, asi que debe ser o amigo de lista de
 *    amigos o a un miembro del clan"
 *
 * Two horizontal tabs: Friends | Clan members. User picks ONE actor.
 * Backend then validates that the picked actor owns a UserCollection of
 * the same template (giftToActor enforces it). Caller surfaces the error.
 */
import { friendsApi, socialApi, type ClanMemberSummary, type FriendSummary } from '@collexionis/lib';
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { SelectionModal } from '@/components/ui/SelectionModal';

export interface RecipientPickerProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (recipient: { actorId: string; displayName: string }) => void;
  /** Optional: actor id to exclude (current user). */
  excludeActorId?: string | null;
  /** Optional initial tab. */
  initialTab?: 'friend' | 'clan';
  /** Optional: lock the picker to a single tab (hides switcher). */
  forceTab?: 'friend' | 'clan';
}

interface RecipientRow {
  actorId: string;
  displayName: string;
  avatarUrl: string | null;
  source: 'friend' | 'clan';
  subtitle?: string | null;
}

export const RecipientPicker: React.FC<RecipientPickerProps> = ({
  visible,
  onClose,
  onSelect,
  excludeActorId,
  initialTab,
  forceTab,
}) => {
  const palette = useThemePalette();
  const { t } = useI18n();
  const [tab, setTab] = useState<'friend' | 'clan'>(forceTab ?? initialTab ?? 'friend');
  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [clanMembers, setClanMembers] = useState<ClanMemberSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Re-sync tab when caller changes forceTab/initialTab while modal is closed.
  useEffect(() => {
    if (!visible) return;
    if (forceTab) setTab(forceTab);
    else if (initialTab) setTab(initialTab);
  }, [visible, forceTab, initialTab]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const [fs, myClan] = await Promise.all([
          friendsApi.listFriends(1, 100).catch(() => [] as FriendSummary[]),
          socialApi.getMyClan().catch(() => null),
        ]);
        if (cancelled) return;
        setFriends(fs);
        if (myClan && (myClan as any)?.clan?.id) {
          const cms = await socialApi
            .getClanMembers(String((myClan as any).clan.id), 1, 200)
            .catch(() => [] as ClanMemberSummary[]);
          if (!cancelled) setClanMembers(cms);
        } else {
          setClanMembers([]);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const items = useMemo<RecipientRow[]>(() => {
    if (tab === 'friend') {
      return friends
        .filter((f) => f.actorId !== excludeActorId)
        .map((f) => ({
          actorId: f.actorId,
          displayName: f.displayName || f.nickname || f.actorId.slice(0, 8),
          avatarUrl: f.avatarUrl,
          source: 'friend' as const,
          subtitle: f.nickname,
        }));
    }
    return clanMembers
      .filter((m) => m.actorId !== excludeActorId)
      .map((m) => ({
        actorId: m.actorId,
        displayName: m.displayName || m.nickname || m.actorId.slice(0, 8),
        avatarUrl: m.avatarUrl,
        source: 'clan' as const,
        subtitle: m.role,
      }));
  }, [tab, friends, clanMembers, excludeActorId]);

  return (
    <SelectionModal<RecipientRow>
      visible={visible}
      onClose={onClose}
      title={
        tab === 'friend'
          ? t('inspectorActions.pickerTitleFriend')
          : t('inspectorActions.pickerTitleClanMember')
      }
      emptyText={
        tab === 'friend'
          ? t('inspectorActions.pickerEmptyFriend')
          : t('inspectorActions.pickerEmptyClanMember')
      }
      loading={loading}
      errorText={error}
      items={items}
      keyExtractor={(r) => `${r.source}:${r.actorId}`}
      headerSlot={forceTab ? null : <RecipientTabs tab={tab} onChange={setTab} />}
      renderItem={(r) => (
        <View
          style={[
            styles.row,
            {
              borderColor: withAlpha(palette.pastelGold, 0.52),
              backgroundColor: withAlpha(palette.pastelGold, 0.08),
            },
          ]}
        >
          {r.avatarUrl ? (
            <Image
              source={{ uri: r.avatarUrl }}
              style={[
                styles.avatar,
                { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.3), borderColor: withAlpha(palette.pastelGold, 0.45) },
              ]}
              contentFit="cover"
            />
          ) : (
            <View
              style={[
                styles.avatar,
                { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.3), borderColor: withAlpha(palette.pastelGold, 0.45) },
              ]}
            />
          )}
          <View style={styles.body}>
            <Text style={[styles.name, { color: palette.ivoryWhite }]} numberOfLines={1}>
              {r.displayName}
            </Text>
            {r.subtitle ? (
              <Text style={[styles.meta, { color: palette.collectorTextMeta }]} numberOfLines={1}>
                {r.subtitle}
              </Text>
            ) : null}
          </View>
          <View style={[styles.sourceBadge, { borderColor: withAlpha(palette.pastelGold, 0.5), backgroundColor: withAlpha(palette.pastelGold, 0.12) }]}>
            <Text style={[styles.sourceBadgeText, { color: palette.pastelGold }]}>{r.source === 'friend' ? t('inspectorActions.tabFriends') : t('inspectorActions.tabClan')}</Text>
          </View>
        </View>
      )}
      onSelect={(r) => {
        onClose();
        onSelect({ actorId: r.actorId, displayName: r.displayName });
      }}
    />
  );
};

// Tab switcher rendered above the modal; we expose a separate component
// to avoid bloating SelectionModal. Mounted by caller next to RecipientPicker.
export const RecipientTabs: React.FC<{
  tab: 'friend' | 'clan';
  onChange: (next: 'friend' | 'clan') => void;
}> = ({ tab, onChange }) => {
  const palette = useThemePalette();
  const { t } = useI18n();
  return (
    <View style={tabStyles.row}>
      {(['friend', 'clan'] as const).map((k) => {
        const active = tab === k;
        return (
          <TouchableOpacity
            key={k}
            onPress={() => onChange(k)}
            style={[
              tabStyles.btn,
              {
                borderColor: active ? palette.pastelGold : withAlpha(palette.collectorBorderSoft, 0.5),
                backgroundColor: active
                  ? withAlpha(palette.pastelGold, 0.14)
                  : withAlpha(palette.collectorSurfaceSoft, 0.6),
              },
            ]}
          >
            <Text
              style={[
                tabStyles.label,
                { color: active ? palette.pastelGold : palette.collectorTextMeta },
              ]}
            >
              {k === 'friend'
                ? t('inspectorActions.tabFriends')
                : t('inspectorActions.tabClan')}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10 },
  avatar: { width: 40, height: 40, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  body: { flex: 1 },
  name: { fontFamily: Fonts.serifSemiBold, fontSize: 14 },
  meta: { fontFamily: Fonts.sans, fontSize: 11, marginTop: 2, textTransform: 'capitalize' },
  sourceBadge: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  sourceBadgeText: { fontFamily: Fonts.sans, fontSize: 10, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },
});

const tabStyles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  btn: { flex: 1, paddingVertical: 8, borderRadius: 999, borderWidth: 1, alignItems: 'center' },
  label: { fontFamily: Fonts.serifSemiBold, fontSize: 12, letterSpacing: 0.3 },
});
