/**
 * QRGenerator
 * Ephemeral QR transfer modal. Owner shows the QR; receiver scans it.
 *
 * Lifecycle:
 *  - On mount: tradingApi.issueQrTransfer() returns { jti, expiresAt, ttlMs }.
 *  - We render `react-native-qrcode-svg` with the jti as payload.
 *  - Countdown ticks to expiration. Polls inspectQrTransfer every 3s; if
 *    backend reports `consumed`, we surface success state.
 *  - Token is single-use, lives only in server memory while the modal is open.
 */
import { Ionicons } from '@expo/vector-icons';
import { tradingApi } from '@collexionis/lib';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';

export type QrAssetType = 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';

export interface QRGeneratorProps {
  visible: boolean;
  onClose: () => void;
  assetType: QrAssetType;
  assetRecordId: string;
  /** Called after the recipient has scanned and the backend has accepted the redemption. */
  onConsumed?: () => void;
}

interface IssuedToken {
  jti: string;
  expiresAt: number;
  ttlMs: number;
}

export const QRGenerator: React.FC<QRGeneratorProps> = ({
  visible,
  onClose,
  assetType,
  assetRecordId,
  onConsumed,
}) => {
  const palette = useThemePalette();
  const { t } = useI18n();
  const [token, setToken] = useState<IssuedToken | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [consumed, setConsumed] = useState(false);
  const consumedRef = useRef(false);

  const issue = useCallback(async () => {
    setLoading(true);
    setError(null);
    setConsumed(false);
    consumedRef.current = false;
    try {
      const res = await tradingApi.issueQrTransfer({ assetType, assetRecordId });
      setToken(res);
      setSecondsLeft(Math.max(0, Math.round(res.ttlMs / 1000)));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('inspectorActions.qrIssueFailed'));
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, [assetType, assetRecordId, t]);

  // (Re)issue when modal opens.
  useEffect(() => {
    if (!visible) {
      setToken(null);
      setError(null);
      setConsumed(false);
      consumedRef.current = false;
      return;
    }
    void issue();
  }, [visible, issue]);

  // Countdown.
  useEffect(() => {
    if (!visible || !token || consumed) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        const next = Math.max(0, Math.round((token.expiresAt - Date.now()) / 1000));
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [visible, token, consumed]);

  // Poll consumed.
  useEffect(() => {
    if (!visible || !token || consumed) return;
    let cancelled = false;
    const poll = async () => {
      if (cancelled || consumedRef.current) return;
      try {
        const res = await tradingApi.inspectQrTransfer(token.jti);
        if (cancelled) return;
        if (res.consumed) {
          consumedRef.current = true;
          setConsumed(true);
          onConsumed?.();
        }
      } catch {
        // Ignore transient errors; user can regenerate manually.
      }
    };
    const id = setInterval(poll, 3000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [visible, token, consumed, onConsumed]);

  const expired = !!token && !consumed && secondsLeft <= 0;
  const subtitle =
    assetType === 'USER_COLLECTION'
      ? t('inspectorActions.qrSubtitleCollection')
      : t('inspectorActions.qrSubtitleItem');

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
              {t('inspectorActions.qrTitle')}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={20} color={palette.collectorTextMeta} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.subtitle, { color: palette.collectorTextMeta }]}>{subtitle}</Text>

          <View style={styles.qrBox}>
            {loading ? (
              <View style={styles.qrPlaceholder}>
                <ActivityIndicator color={palette.pastelGold} />
                <Text style={[styles.placeholderText, { color: palette.collectorTextMeta }]}>
                  {t('inspectorActions.qrIssuing')}
                </Text>
              </View>
            ) : error ? (
              <View style={styles.qrPlaceholder}>
                <Ionicons name="warning-outline" size={32} color={palette.destructive} />
                <Text style={[styles.placeholderText, { color: palette.destructive }]}>{error}</Text>
              </View>
            ) : consumed ? (
              <View style={styles.qrPlaceholder}>
                <Ionicons name="checkmark-circle" size={48} color={palette.pastelGold} />
                <Text style={[styles.placeholderText, { color: palette.ivoryWhite }]}>
                  {t('inspectorActions.qrConsumed')}
                </Text>
              </View>
            ) : expired ? (
              <View style={styles.qrPlaceholder}>
                <Ionicons name="time-outline" size={32} color={palette.collectorTextMeta} />
                <Text style={[styles.placeholderText, { color: palette.collectorTextMeta }]}>
                  {t('inspectorActions.qrExpired')}
                </Text>
              </View>
            ) : token ? (
              <View style={styles.qrFrame}>
                <QRCode
                  value={token.jti}
                  size={224}
                  backgroundColor="#ffffff"
                  color="#000000"
                />
              </View>
            ) : null}
          </View>

          {token && !consumed && !expired && !loading && !error ? (
            <Text style={[styles.countdown, { color: palette.pastelGold }]}>
              {t('inspectorActions.qrExpiresIn').replace('{{seconds}}', String(secondsLeft))}
            </Text>
          ) : null}

          <View style={styles.actions}>
            {(!consumed && (expired || error)) ? (
              <TouchableOpacity
                onPress={issue}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: palette.pastelGold },
                ]}
              >
                <Text style={[styles.primaryLabel, { color: palette.background }]}>
                  {t('inspectorActions.qrRegenerate')}
                </Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.secondaryBtn,
                { borderColor: withAlpha(palette.collectorBorderSoft, 0.6) },
              ]}
            >
              <Text style={[styles.secondaryLabel, { color: palette.collectorTextBody }]}>
                {t('inspectorActions.qrClose')}
              </Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  title: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 15,
    letterSpacing: 0.4,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 14,
    paddingHorizontal: 6,
  },
  qrBox: {
    width: 244,
    height: 244,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrFrame: {
    padding: 10,
    backgroundColor: '#ffffff',
    borderRadius: 12,
  },
  qrPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 10,
  },
  placeholderText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    textAlign: 'center',
  },
  countdown: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.2,
    marginTop: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    width: '100%',
    justifyContent: 'center',
  },
  primaryBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
  },
  primaryLabel: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  secondaryBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  secondaryLabel: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    letterSpacing: 1.0,
  },
});
