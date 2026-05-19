/**
 * ImageSourceModal
 *
 * Custom modal to pick the source for an image upload (gallery or camera).
 * Replaces the native `Alert.alert` source picker so the UX matches the
 * rest of the inspectors/explorer flows (ReportReasonModal, SelectionModal,
 * etc.) and so the user can clearly see that the camera option exists —
 * the OS gallery picker does NOT offer camera capture inline on Android,
 * which was the original confusion behind this fix.
 */
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';

export type ImageSource = 'library' | 'camera';

export interface ImageSourceModalProps {
  visible: boolean;
  onClose: () => void;
  onPick: (source: ImageSource) => void;
  /** Optional override for the title. Defaults to `inspectorImage.addTitle`. */
  titleKey?: string;
  /** Optional override for the helper line. Defaults to `inspectorImage.addPrompt`. */
  promptKey?: string;
}

interface SourceRow {
  source: ImageSource;
  icon: keyof typeof Ionicons.glyphMap;
  labelKey: string;
  hintKey: string;
}

const SOURCES: ReadonlyArray<SourceRow> = [
  {
    source: 'library',
    icon: 'images-outline',
    labelKey: 'inspectorImage.fromLibrary',
    hintKey: 'inspectorImage.fromLibraryHint',
  },
  {
    source: 'camera',
    icon: 'camera-outline',
    labelKey: 'inspectorImage.fromCamera',
    hintKey: 'inspectorImage.fromCameraHint',
  },
];

export const ImageSourceModal: React.FC<ImageSourceModalProps> = ({
  visible,
  onClose,
  onPick,
  titleKey = 'inspectorImage.addTitle',
  promptKey = 'inspectorImage.addPrompt',
}) => {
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
            <View style={styles.headerTitleBlock}>
              <Text style={[styles.title, { color: palette.collectorTextHeading }]} numberOfLines={2}>
                {t(titleKey)}
              </Text>
              <Text style={[styles.subtitle, { color: palette.collectorTextMeta }]} numberOfLines={2}>
                {t(promptKey)}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={t('inspectorImage.cancel')}
            >
              <Ionicons name="close" size={18} color={palette.collectorTextMeta} />
            </TouchableOpacity>
          </View>

          <View style={styles.list}>
            {SOURCES.map((row, idx) => (
              <Pressable
                key={row.source}
                onPress={() => {
                  onClose();
                  onPick(row.source);
                }}
                style={({ pressed }: { pressed: boolean }) => [
                  styles.row,
                  {
                    borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                    borderColor: withAlpha(palette.collectorBorderSoft, 0.25),
                    backgroundColor: pressed ? withAlpha(palette.collectorBorderSoft, 0.12) : 'transparent',
                  },
                ]}
              >
                <View
                  style={[
                    styles.iconCircle,
                    {
                      borderColor: withAlpha(palette.pastelGold, 0.55),
                      backgroundColor: withAlpha(palette.pastelGold, 0.12),
                    },
                  ]}
                >
                  <Ionicons name={row.icon} size={18} color={palette.pastelGold} />
                </View>
                <View style={styles.rowTextBlock}>
                  <Text style={[styles.rowLabel, { color: palette.ivoryWhite }]} numberOfLines={1}>
                    {t(row.labelKey)}
                  </Text>
                  <Text style={[styles.rowHint, { color: palette.collectorTextMeta }]} numberOfLines={2}>
                    {t(row.hintKey)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={withAlpha(palette.collectorTextMeta, 0.7)} />
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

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
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerTitleBlock: { flex: 1, marginRight: 12, gap: 4 },
  title: { fontFamily: Fonts.serifSemiBold, fontSize: 14, letterSpacing: 0.4 },
  subtitle: { fontFamily: Fonts.sans, fontSize: 11.5, letterSpacing: 0.2 },
  list: { paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextBlock: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: '600' },
  rowHint: { fontFamily: Fonts.sans, fontSize: 11.5, letterSpacing: 0.2 },
});
