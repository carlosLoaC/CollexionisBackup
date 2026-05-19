/**
 * Generic selection modal: scrollable list of options + cancel.
 * Items are rendered via a `renderItem` function so callers can decorate
 * (avatar, subtitle, badges). Selecting an item calls `onSelect(item)` and
 * closes the modal.
 *
 * Designed for 3 inspector pickers (Phase 6):
 *  - Move target UserCollection (filter same template)
 *  - Gift recipient: friend or clan member (single-recipient rule)
 *  - Move-duplicates target UserCollection
 */
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';

export interface SelectionModalProps<T> {
  visible: boolean;
  onClose: () => void;
  title: string;
  emptyText?: string;
  loading?: boolean;
  errorText?: string | null;
  items: ReadonlyArray<T>;
  keyExtractor: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
  onSelect: (item: T) => void;
  /** Optional sub-header rendered between title bar and the list (e.g., tabs). */
  headerSlot?: React.ReactNode;
}

export function SelectionModal<T>({
  visible,
  onClose,
  title,
  emptyText,
  loading,
  errorText,
  items,
  keyExtractor,
  renderItem,
  onSelect,
  headerSlot,
}: SelectionModalProps<T>) {
  const palette = useThemePalette();
  const { t } = useI18n();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[
            styles.card,
            {
              backgroundColor: palette.collectorSurfaceSoft,
              borderColor: withAlpha(palette.collectorBorderSoft, 0.5),
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.collectorTextHeading }]} numberOfLines={1}>
              {title}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={t('inspectorActions.cancel')}
            >
              <Ionicons name="close" size={18} color={palette.collectorTextMeta} />
            </TouchableOpacity>
          </View>

          {headerSlot}

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={palette.pastelGold} />
            </View>
          ) : errorText ? (
            <View style={styles.center}>
              <Text style={[styles.empty, { color: palette.destructive }]}>{errorText}</Text>
            </View>
          ) : items.length === 0 ? (
            <View style={styles.center}>
              <Text style={[styles.empty, { color: palette.collectorTextMeta }]}>
                {emptyText ?? t('inspectorActions.pickerEmpty')}
              </Text>
            </View>
          ) : (
            <FlatList
              data={items as T[]}
              keyExtractor={keyExtractor}
              keyboardShouldPersistTaps="handled"
              ItemSeparatorComponent={() => (
                <View style={[styles.sep, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.25) }]} />
              )}
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => onSelect(item)}
                  style={styles.row}
                  accessibilityRole="button"
                >
                  {renderItem(item)}
                </TouchableOpacity>
              )}
            />
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 14,
    letterSpacing: 0.4,
    flex: 1,
    marginRight: 12,
  },
  center: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sep: {
    height: StyleSheet.hairlineWidth,
  },
});
