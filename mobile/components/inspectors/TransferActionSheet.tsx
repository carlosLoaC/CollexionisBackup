/**
 * TransferActionSheet
 * Bottom sheet shown when the user taps "Transferir" on an inspector.
 * Lists 4 options:
 *   - To another collection of mine (intra-user move)
 *   - To a friend (with search)
 *   - To a clan member (with search)
 *   - Via QR (live ephemeral)
 *
 * The sheet only emits intents; the parent (Item.inspector / Collection.inspector)
 * wires the actual flows because data shape and APIs differ per asset.
 */
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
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

export type TransferOption = 'collection' | 'friend' | 'clan' | 'qr';

export interface TransferActionSheetProps {
  visible: boolean;
  onClose: () => void;
  onPick: (option: TransferOption) => void;
  /** Hide intra-user "to my collection" option when not applicable (e.g., Collection inspector). */
  enableCollection?: boolean;
  /** Restrict displayed options. Defaults to all four. */
  enabledOptions?: ReadonlyArray<TransferOption>;
}

export const TransferActionSheet: React.FC<TransferActionSheetProps> = ({
  visible,
  onClose,
  onPick,
  enableCollection = true,
  enabledOptions,
}) => {
  const palette = useThemePalette();
  const { t } = useI18n();

  const allowed = (id: TransferOption) => !enabledOptions || enabledOptions.includes(id);

  type IconName = React.ComponentProps<typeof Ionicons>['name'];
  const options: Array<{
    id: TransferOption;
    icon: IconName;
    labelKey: string;
    hintKey: string;
  }> = [
    ...(enableCollection && allowed('collection')
      ? ([
          {
            id: 'collection' as const,
            icon: 'folder-open-outline' as IconName,
            labelKey: 'inspectorActions.transferToCollection',
            hintKey: 'inspectorActions.transferToCollectionHint',
          },
        ])
      : []),
    ...(allowed('friend')
      ? ([
          {
            id: 'friend' as const,
            icon: 'person-outline' as IconName,
            labelKey: 'inspectorActions.transferToFriend',
            hintKey: 'inspectorActions.transferToFriendHint',
          },
        ])
      : []),
    ...(allowed('clan')
      ? ([
          {
            id: 'clan' as const,
            icon: 'people-outline' as IconName,
            labelKey: 'inspectorActions.transferToClanMember',
            hintKey: 'inspectorActions.transferToClanMemberHint',
          },
        ])
      : []),
    ...(allowed('qr')
      ? ([
          {
            id: 'qr' as const,
            icon: 'qr-code-outline' as IconName,
            labelKey: 'inspectorActions.transferViaQr',
            hintKey: 'inspectorActions.transferViaQrHint',
          },
        ])
      : []),
  ];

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
            <Text style={[styles.title, { color: palette.collectorTextHeading }]}>
              {t('inspectorActions.transferTitle')}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={20} color={palette.collectorTextMeta} />
            </TouchableOpacity>
          </View>

          <View style={styles.list}>
            {options.map((opt, idx) => (
              <TouchableOpacity
                key={opt.id}
                style={[
                  styles.row,
                  idx > 0 && {
                    borderTopColor: withAlpha(palette.collectorBorderSoft, 0.25),
                    borderTopWidth: StyleSheet.hairlineWidth,
                  },
                ]}
                onPress={() => {
                  onClose();
                  // Defer to next tick so the close animation doesn't fight the next modal.
                  setTimeout(() => onPick(opt.id), 0);
                }}
              >
                <View
                  style={[
                    styles.iconBox,
                    { backgroundColor: withAlpha(palette.pastelGold, 0.14) },
                  ]}
                >
                  <Ionicons name={opt.icon} size={18} color={palette.pastelGold} />
                </View>
                <View style={styles.body}>
                  <Text style={[styles.label, { color: palette.ivoryWhite }]}>
                    {t(opt.labelKey)}
                  </Text>
                  <Text style={[styles.hint, { color: palette.collectorTextMeta }]}>
                    {t(opt.hintKey)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={palette.collectorTextMeta} />
              </TouchableOpacity>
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
    justifyContent: 'flex-end',
  },
  card: {
    width: '100%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingBottom: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  title: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 15,
    letterSpacing: 0.4,
  },
  list: {
    paddingHorizontal: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 14,
    gap: 14,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  hint: {
    fontFamily: Fonts.sans,
    fontSize: 11,
  },
});
