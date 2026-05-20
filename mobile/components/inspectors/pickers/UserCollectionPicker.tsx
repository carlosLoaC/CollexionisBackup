/**
 * UserCollectionPicker
 * Lists current user's UserCollections filtered by template (collectionId).
 * Used for: move UserItem, move duplicates between sibling UserCollections.
 *
 * Excludes the source UserCollection so the user can't pick the origin.
 */
import { inventoryApi } from '@collexionis/lib';
import type { DisplayCollection } from '@collexionis/lib/models';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Fonts, withAlpha } from '@/constants/globals';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { SelectionModal } from '@/components/ui/SelectionModal';

export interface UserCollectionPickerProps {
  visible: boolean;
  onClose: () => void;
  /** Catalog template id — only UCs with this collectionId are shown. */
  collectionId: string;
  /** Source UserCollection id to exclude from the list. */
  excludeUserCollectionId?: string | null;
  onSelect: (uc: DisplayCollection) => void;
  title?: string;
}

export const UserCollectionPicker: React.FC<UserCollectionPickerProps> = ({
  visible,
  onClose,
  collectionId,
  excludeUserCollectionId,
  onSelect,
  title,
}) => {
  const palette = useThemePalette();
  const { t } = useI18n();
  const { actorId } = useAuth();
  const [items, setItems] = useState<DisplayCollection[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const handleCreateAndSelect = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const created = await inventoryApi.addCollectionToInventory({ collectionId });
      onClose();
      onSelect(created);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert(t('inspectorActions.createCollectionFailed'), msg);
    } finally {
      setCreating(false);
    }
  };

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    inventoryApi
      .getMyCollections(actorId ?? undefined, 1, 120)
      .then((all) => {
        if (cancelled) return;
        const filtered = all.filter(
          (uc) =>
            uc.CollectionId === collectionId &&
            uc.Id !== excludeUserCollectionId,
        );
        setItems(filtered);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, actorId, collectionId, excludeUserCollectionId]);

  return (
    <SelectionModal<DisplayCollection>
      visible={visible}
      onClose={onClose}
      title={title ?? t('inspectorActions.pickerTitleUserCollection')}
      emptyText={t('inspectorActions.pickerEmptyUserCollection')}
      loading={loading}
      errorText={error}
      items={items}
      keyExtractor={(uc) => uc.Id}
      headerSlot={
        <Pressable
          onPress={handleCreateAndSelect}
          disabled={creating}
          style={({ pressed }: { pressed: boolean }) => [
            styles.createRow,
            {
              borderColor: withAlpha(palette.pastelGold, 0.5),
              backgroundColor: withAlpha(palette.pastelGold, pressed ? 0.18 : 0.08),
              opacity: creating ? 0.6 : 1,
            },
          ]}
        >
          {creating ? (
            <ActivityIndicator size="small" color={palette.pastelGold} />
          ) : (
            <Ionicons name="add-circle-outline" size={18} color={palette.pastelGold} />
          )}
          <Text style={[styles.createText, { color: palette.pastelGold }]} numberOfLines={1}>
            {t('inspectorActions.createNewCollection')}
          </Text>
        </Pressable>
      }
      renderItem={(uc) => (
        <View style={styles.row}>
          {uc.InventoryPrimaryImageUrl || uc.Collection?.PrimaryImageUrl || uc.Collection?.ImageUrl ? (
            <Image
              source={{ uri: (uc.InventoryPrimaryImageUrl ?? uc.Collection?.PrimaryImageUrl ?? uc.Collection?.ImageUrl) ?? undefined }}
              style={[styles.thumb, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.3) }]}
              contentFit="cover"
            />
          ) : (
            <View style={[styles.thumb, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.3) }]} />
          )}
          <View style={styles.body}>
            <Text style={[styles.name, { color: palette.ivoryWhite }]} numberOfLines={1}>
              {uc.Nickname || uc.Collection?.Name || '—'}
            </Text>
            <Text style={[styles.meta, { color: palette.collectorTextMeta }]} numberOfLines={1}>
              {uc.OwnedItemsCount ?? 0}/{uc.TotalItemsCount ?? 0} · {uc.CopiesCount ?? 1}x
            </Text>
          </View>
        </View>
      )}
      onSelect={(uc) => {
        onClose();
        onSelect(uc);
      }}
    />
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  body: { flex: 1 },
  name: { fontFamily: Fonts.serifSemiBold, fontSize: 14 },
  meta: { fontFamily: Fonts.sans, fontSize: 11, marginTop: 2 },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  createText: { fontFamily: Fonts.serifSemiBold, fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },
});
