/**
 * QRScanner
 * Receiver-side: scans an ephemeral QR token shown by the owner and calls
 * tradingApi.redeemQrTransfer. On success, surfaces a localized message
 * and closes. The redemption creates a TradingGift PENDING record so the
 * incoming transfer appears in the Transfers tab and the owner gets a
 * pending state on their gifts feed.
 */
import { Ionicons } from '@expo/vector-icons';
import { tradingApi } from '@collexionis/lib';
import { CameraView, useCameraPermissions } from 'expo-camera';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

export interface QRScannerProps {
  visible: boolean;
  onClose: () => void;
  /** Called after a successful redemption so callers can refresh lists. */
  onRedeemed?: (info: { assetType: string; assetRecordId: string; ownerId: string }) => void;
}

export const QRScanner: React.FC<QRScannerProps> = ({ visible, onClose, onRedeemed }) => {
  const palette = useThemePalette();
  const { t } = useI18n();
  const [permission, requestPermission] = useCameraPermissions();
  const [redeeming, setRedeeming] = useState(false);
  const lastScannedRef = useRef<string | null>(null);

  const handleScanned = useCallback(
    async ({ data }: { data: string }) => {
      if (!data || redeeming) return;
      if (lastScannedRef.current === data) return;
      lastScannedRef.current = data;
      setRedeeming(true);
      try {
        const res = await tradingApi.redeemQrTransfer({ jti: data });
        const successKey =
          res.assetType === 'USER_COLLECTION'
            ? 'inspectorActions.qrReceivedCollection'
            : 'inspectorActions.qrReceivedItem';
        Alert.alert(t('inspectorActions.qrTitle'), t(successKey));
        onRedeemed?.({
          assetType: res.assetType,
          assetRecordId: res.assetRecordId,
          ownerId: res.ownerId,
        });
        onClose();
      } catch (e) {
        const msg = e instanceof Error ? e.message : t('inspectorActions.qrScanInvalid');
        const isSelf = /scanner cannot be the owner|self/i.test(msg);
        Alert.alert(
          t('inspectorActions.qrTitle'),
          isSelf ? t('inspectorActions.qrScanSelf') : t('inspectorActions.qrScanInvalid'),
        );
        // Allow retry with the same QR after a short delay if user fixes setup.
        setTimeout(() => {
          lastScannedRef.current = null;
        }, 1500);
      } finally {
        setRedeeming(false);
      }
    },
    [redeeming, t, onRedeemed, onClose],
  );

  const renderBody = () => {
    if (!permission) {
      return (
        <View style={styles.center}>
          <ActivityIndicator color={palette.pastelGold} />
        </View>
      );
    }
    if (!permission.granted) {
      return (
        <View style={styles.center}>
          <Ionicons name="videocam-off-outline" size={36} color={palette.collectorTextMeta} />
          <Text style={[styles.placeholder, { color: palette.collectorTextMeta }]}>
            {t('inspectorActions.qrScanCameraDenied')}
          </Text>
          <TouchableOpacity
            onPress={requestPermission}
            style={[styles.primaryBtn, { backgroundColor: palette.pastelGold }]}
          >
            <Text style={[styles.primaryLabel, { color: palette.background }]}>
              {t('inspectorActions.qrScanCameraRequest')}
            </Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={styles.cameraWrap}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={redeeming ? undefined : handleScanned}
        />
        <View style={styles.frameOverlay} pointerEvents="none">
          <View style={[styles.frame, { borderColor: palette.pastelGold }]} />
        </View>
        {redeeming ? (
          <View style={styles.redeemingOverlay} pointerEvents="none">
            <ActivityIndicator color={palette.pastelGold} />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: palette.background }]}>
        <View
          style={[
            styles.header,
            { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.3) },
          ]}
        >
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close" size={22} color={palette.ivoryWhite} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: palette.ivoryWhite }]}>
            {t('inspectorActions.qrScannerTitle')}
          </Text>
          <View style={{ width: 22 }} />
        </View>
        {renderBody()}
        <Text style={[styles.hint, { color: palette.collectorTextMeta }]}>
          {t('inspectorActions.qrScannerHint')}
        </Text>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 16,
    letterSpacing: 0.4,
  },
  cameraWrap: {
    flex: 1,
    overflow: 'hidden',
  },
  frameOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: 240,
    height: 240,
    borderWidth: 2,
    borderRadius: 18,
    backgroundColor: 'transparent',
  },
  redeemingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingHorizontal: 24,
  },
  placeholder: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    textAlign: 'center',
  },
  primaryBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
    marginTop: 4,
  },
  primaryLabel: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  hint: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 14,
  },
});
