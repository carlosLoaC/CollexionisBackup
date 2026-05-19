/**
 * ConfirmDialog
 *
 * Custom in-app confirmation modal. Replaces native `Alert.alert` so we can:
 *  - render an X (close) button in the top-right corner,
 *  - tint the action buttons (e.g. red destructive variant for delete),
 *  - keep typography/styling consistent with `SelectionModal`.
 */
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { usePanelFrame } from '@/components/ui/panel-layout';

/** Hard-coded danger color (red-pinkish) — universal "destructive" hue. */
export const DANGER_RED = '#E5484D';

export interface ConfirmDialogProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  body?: string;
  /** Confirm button label. Defaults to `inspectorActions.confirm`. */
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'normal';
  busy?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  visible,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel,
  cancelLabel,
  variant = 'normal',
  busy = false,
}) => {
  const palette = useThemePalette();
  const { t } = useI18n();
  const frame = usePanelFrame('confirm');
  const isDanger = variant === 'danger';
  const accent = isDanger ? DANGER_RED : palette.pastelGold;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={busy ? undefined : onClose}>
        <Pressable
          style={[
            styles.card,
            {
              width: frame.width,
              maxHeight: frame.maxHeight,
              borderRadius: frame.radius,
              backgroundColor: palette.collectorSurfaceSoft,
              borderColor: withAlpha(palette.collectorBorderSoft, 0.5),
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.collectorTextHeading }]} numberOfLines={2}>
              {title}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              disabled={busy}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={t('inspectorActions.cancel')}
            >
              <Ionicons name="close" size={18} color={palette.collectorTextMeta} />
            </TouchableOpacity>
          </View>

          {body ? (
            <Text style={[styles.body, { color: palette.collectorTextMeta }]}>{body}</Text>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              onPress={onClose}
              disabled={busy}
              style={({ pressed }: { pressed: boolean }) => [
                styles.btn,
                {
                  borderColor: withAlpha(palette.collectorBorderSoft, 0.5),
                  backgroundColor: pressed ? withAlpha(palette.collectorBorderSoft, 0.2) : 'transparent',
                },
              ]}
            >
              <Text style={[styles.btnText, { color: palette.collectorTextMeta }]}>
                {cancelLabel ?? t('inspectorActions.cancel')}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void onConfirm()}
              disabled={busy}
              style={({ pressed }: { pressed: boolean }) => [
                styles.btn,
                {
                  borderColor: accent,
                  backgroundColor: pressed ? withAlpha(accent, 0.85) : accent,
                  opacity: busy ? 0.6 : 1,
                },
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={isDanger ? '#fff' : palette.collectorTextHeading} />
              ) : (
                <Text style={[styles.btnText, { color: isDanger ? '#fff' : palette.collectorTextHeading }]}>
                  {confirmLabel ?? t('inspectorActions.confirm')}
                </Text>
              )}
            </Pressable>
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
    paddingHorizontal: 16,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    paddingBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  title: { fontFamily: Fonts.serifSemiBold, fontSize: 15, letterSpacing: 0.4, flex: 1, marginRight: 12 },
  body: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  btn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontFamily: Fonts.serifSemiBold, fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },
});
