/**
 * ReportReasonModal
 *
 * Custom modal to pick a content-report reason. Replaces the native
 * `Alert.alert` reason picker so that:
 *  - the X close button is always available in the top-right corner,
 *  - the visual style is consistent with `SelectionModal`.
 */
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';

export type ContentReportReason =
  | 'COPY_OF_ORIGINAL'
  | 'RULES_INFRINGEMENT'
  | 'INAPPROPRIATE_CONTENT'
  | 'SPAM_OR_LOW_QUALITY'
  | 'WRONG_DATA';

interface ReasonRow {
  reason: ContentReportReason;
  labelKey: string;
}

const REASONS: ReadonlyArray<ReasonRow> = [
  { reason: 'COPY_OF_ORIGINAL', labelKey: 'inspectorActions.reasonCopy' },
  { reason: 'RULES_INFRINGEMENT', labelKey: 'inspectorActions.reasonRules' },
  { reason: 'INAPPROPRIATE_CONTENT', labelKey: 'inspectorActions.reasonInappropriate' },
  { reason: 'SPAM_OR_LOW_QUALITY', labelKey: 'inspectorActions.reasonSpam' },
  { reason: 'WRONG_DATA', labelKey: 'inspectorActions.reasonWrongData' },
];

export interface ReportReasonModalProps {
  visible: boolean;
  onClose: () => void;
  onPick: (reason: ContentReportReason) => void;
}

export const ReportReasonModal: React.FC<ReportReasonModalProps> = ({ visible, onClose, onPick }) => {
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
            <Text style={[styles.title, { color: palette.collectorTextHeading }]} numberOfLines={2}>
              {t('inspectorActions.reportPickReason')}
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

          <View style={styles.list}>
            {REASONS.map((row, idx) => (
              <Pressable
                key={row.reason}
                onPress={() => {
                  onClose();
                  onPick(row.reason);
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
                <Text style={[styles.rowText, { color: palette.ivoryWhite }]} numberOfLines={2}>
                  {t(row.labelKey)}
                </Text>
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
    maxHeight: '80%',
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
  title: { fontFamily: Fonts.serifSemiBold, fontSize: 14, letterSpacing: 0.4, flex: 1, marginRight: 12 },
  list: { paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  rowText: { fontFamily: Fonts.sans, fontSize: 13, flex: 1, marginRight: 12 },
});
