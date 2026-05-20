import { Ionicons } from '@expo/vector-icons';
import { friendsApi, inventoryApi, socialApi, tradingApi, type DisplayCollection } from '@collexionis/lib';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';

type TransferOption = 'collection' | 'friend' | 'clan' | 'qr';
type ViewMode = 'root' | 'collection' | 'friend' | 'clan' | 'qr';

type QrAssetType = 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';

interface IssuedToken {
  jti: string;
  expiresAt: number;
  ttlMs: number;
}

type RecipientRow = {
  actorId: string;
  displayName: string;
  avatarUrl: string | null;
  subtitle?: string | null;
};

export interface TransferFlowSheetProps {
  visible: boolean;
  onClose: () => void;
  enabledOptions?: ReadonlyArray<TransferOption>;
  collectionId?: string;
  excludeUserCollectionId?: string | null;
  onSelectCollection?: (targetUserCollectionId: string) => Promise<void> | void;
  onSelectRecipient?: (recipientActorId: string) => Promise<void> | void;
  allowCreateCollection?: boolean;
  assetType?: QrAssetType;
  assetRecordId?: string;
  onConsumed?: () => void;
}

export const TransferFlowSheet: React.FC<TransferFlowSheetProps> = ({
  visible,
  onClose,
  enabledOptions,
  collectionId,
  excludeUserCollectionId,
  onSelectCollection,
  onSelectRecipient,
  allowCreateCollection = true,
  assetType,
  assetRecordId,
  onConsumed,
}) => {
  const palette = useThemePalette();
  const { t } = useI18n();
  const [mode, setMode] = useState<ViewMode>('root');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [collectionItems, setCollectionItems] = useState<DisplayCollection[]>([]);
  const [loadingCollections, setLoadingCollections] = useState(false);

  const [friends, setFriends] = useState<RecipientRow[]>([]);
  const [clanMembers, setClanMembers] = useState<RecipientRow[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);

  const [token, setToken] = useState<IssuedToken | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [qrError, setQrError] = useState<string | null>(null);
  const [consumed, setConsumed] = useState(false);
  const consumedRef = useRef(false);

  const allowed = useCallback(
    (id: TransferOption) => !enabledOptions || enabledOptions.includes(id),
    [enabledOptions],
  );

  const rootOptions = useMemo(
    () => [
      {
        id: 'collection' as const,
        icon: 'folder-open-outline' as const,
        labelKey: 'inspectorActions.transferToCollection',
        hintKey: 'inspectorActions.transferToCollectionHint',
      },
      {
        id: 'friend' as const,
        icon: 'person-outline' as const,
        labelKey: 'inspectorActions.transferToFriend',
        hintKey: 'inspectorActions.transferToFriendHint',
      },
      {
        id: 'clan' as const,
        icon: 'people-outline' as const,
        labelKey: 'inspectorActions.transferToClanMember',
        hintKey: 'inspectorActions.transferToClanMemberHint',
      },
      {
        id: 'qr' as const,
        icon: 'qr-code-outline' as const,
        labelKey: 'inspectorActions.transferViaQr',
        hintKey: 'inspectorActions.transferViaQrHint',
      },
    ].filter((row) => allowed(row.id)),
    [allowed],
  );

  useEffect(() => {
    if (!visible) {
      setMode('root');
      setError(null);
      setQrError(null);
      setToken(null);
      setConsumed(false);
      consumedRef.current = false;
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    if (mode !== 'collection') return;
    if (!collectionId || !onSelectCollection) return;
    let cancelled = false;
    setLoadingCollections(true);
    setError(null);
    inventoryApi
      .getMyCollections(undefined, 1, 120)
      .then((all) => {
        if (cancelled) return;
        setCollectionItems(
          all.filter(
            (uc) => uc.collectionId === collectionId && uc.id !== excludeUserCollectionId,
          ),
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoadingCollections(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, mode, collectionId, excludeUserCollectionId, onSelectCollection]);

  useEffect(() => {
    if (!visible) return;
    if (mode !== 'friend' && mode !== 'clan') return;
    if (!onSelectRecipient) return;
    if (friends.length > 0 || clanMembers.length > 0) return;

    let cancelled = false;
    setLoadingRecipients(true);
    setError(null);
    (async () => {
      try {
        const [fs, myClan] = await Promise.all([
          friendsApi.listFriends(1, 100).catch(() => []),
          socialApi.getMyClan().catch(() => null),
        ]);
        if (cancelled) return;
        setFriends(
          fs.map((f) => ({
            actorId: f.actorId,
            displayName: f.displayName || f.nickname || f.actorId.slice(0, 8),
            avatarUrl: f.avatarUrl || null,
            subtitle: f.nickname,
          })),
        );
        if (myClan && (myClan as any)?.clan?.id) {
          const cms = await socialApi.getClanMembers(String((myClan as any).clan.id), 1, 200).catch(() => []);
          if (cancelled) return;
          setClanMembers(
            cms.map((m) => ({
              actorId: m.actorId,
              displayName: m.displayName || m.nickname || m.actorId.slice(0, 8),
              avatarUrl: m.avatarUrl || null,
              subtitle: m.role,
            })),
          );
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoadingRecipients(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, mode, onSelectRecipient, friends.length, clanMembers.length]);

  const issueQr = useCallback(async () => {
    if (!assetType || !assetRecordId) {
      setQrError(t('inspectorActions.qrIssueFailed'));
      return;
    }
    setLoadingQr(true);
    setQrError(null);
    setConsumed(false);
    consumedRef.current = false;
    try {
      const res = await tradingApi.issueQrTransfer({ assetType, assetRecordId });
      setToken(res);
      setSecondsLeft(Math.max(0, Math.round(res.ttlMs / 1000)));
    } catch (e) {
      setQrError(e instanceof Error ? e.message : t('inspectorActions.qrIssueFailed'));
      setToken(null);
    } finally {
      setLoadingQr(false);
    }
  }, [assetType, assetRecordId, t]);

  useEffect(() => {
    if (!visible || mode !== 'qr') return;
    void issueQr();
  }, [visible, mode, issueQr]);

  useEffect(() => {
    if (!visible || mode !== 'qr' || !token || consumed) return;
    const id = setInterval(() => {
      setSecondsLeft(Math.max(0, Math.round((token.expiresAt - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [visible, mode, token, consumed]);

  useEffect(() => {
    if (!visible || mode !== 'qr' || !token || consumed) return;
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
        // Keep polling; user can regenerate.
      }
    };
    const id = setInterval(poll, 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [visible, mode, token, consumed, onConsumed]);

  const expired = !!token && !consumed && secondsLeft <= 0;

  const title =
    mode === 'root'
      ? t('inspectorActions.transferTitle')
      : mode === 'collection'
        ? t('inspectorActions.transferToCollection')
        : mode === 'friend'
          ? t('inspectorActions.transferToFriend')
          : mode === 'clan'
            ? t('inspectorActions.transferToClanMember')
            : t('inspectorActions.transferViaQr');

  const onGoBack = () => {
    if (mode === 'root') onClose();
    else setMode('root');
  };

  const selectCollection = async (targetId: string) => {
    if (!onSelectCollection || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSelectCollection(targetId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const createAndSelectCollection = async () => {
    if (!collectionId || !allowCreateCollection || busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await inventoryApi.addCollectionToInventory({ collectionId });
      await onSelectCollection?.(created.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const selectRecipient = async (actorId: string) => {
    if (!onSelectRecipient || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSelectRecipient(actorId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const recipientRows = mode === 'friend' ? friends : clanMembers;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[
            styles.card,
            {
              backgroundColor: withAlpha(palette.collectorSurface, 0.98),
              borderColor: withAlpha(palette.collectorBorderSoft, 0.62),
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.header}>
            {mode === 'root' ? (
              <View style={{ width: 20 }} />
            ) : (
              <TouchableOpacity onPress={onGoBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="arrow-back" size={20} color={palette.collectorTextMeta} />
              </TouchableOpacity>
            )}
            <Text style={[styles.title, { color: palette.collectorTextHeading }]} numberOfLines={1}>
              {title}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={20} color={palette.collectorTextMeta} />
            </TouchableOpacity>
          </View>

          {error ? (
            <Text style={[styles.error, { color: palette.destructive }]} numberOfLines={2}>
              {error}
            </Text>
          ) : null}

          {mode === 'root' ? (
            <View style={styles.list}>
              {rootOptions.map((opt, idx) => (
                <TouchableOpacity
                  key={opt.id}
                  style={[
                    styles.row,
                    idx > 0 && {
                      borderTopColor: withAlpha(palette.collectorBorderSoft, 0.25),
                      borderTopWidth: StyleSheet.hairlineWidth,
                    },
                  ]}
                  onPress={() => setMode(opt.id === 'qr' ? 'qr' : opt.id)}
                >
                  <View style={[styles.iconBox, { backgroundColor: withAlpha(palette.pastelGold, 0.14) }]}>
                    <Ionicons name={opt.icon} size={18} color={palette.pastelGold} />
                  </View>
                  <View style={styles.body}>
                    <Text style={[styles.label, { color: palette.ivoryWhite }]}>{t(opt.labelKey)}</Text>
                    <Text style={[styles.hint, { color: palette.collectorTextMeta }]}>{t(opt.hintKey)}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={palette.collectorTextMeta} />
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {mode === 'collection' ? (
            <View style={styles.contentWrap}>
              {allowCreateCollection && collectionId ? (
                <TouchableOpacity
                  onPress={createAndSelectCollection}
                  disabled={busy}
                  style={[
                    styles.createRow,
                    {
                      borderColor: withAlpha(palette.pastelGold, 0.5),
                      backgroundColor: withAlpha(palette.pastelGold, 0.08),
                      opacity: busy ? 0.6 : 1,
                    },
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={palette.pastelGold} />
                  ) : (
                    <Ionicons name="add-circle-outline" size={18} color={palette.pastelGold} />
                  )}
                  <Text style={[styles.createText, { color: palette.pastelGold }]}>
                    {t('inspectorActions.createNewCollection')}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {loadingCollections ? (
                <View style={styles.centered}><ActivityIndicator color={palette.pastelGold} /></View>
              ) : (
                <ScrollView style={{ maxHeight: 320 }}>
                  {collectionItems.map((uc, idx) => (
                    <TouchableOpacity
                      key={uc.id}
                      onPress={() => void selectCollection(uc.id)}
                      disabled={busy}
                      style={[
                        styles.pickRow,
                        idx > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: withAlpha(palette.collectorBorderSoft, 0.2) } : null,
                      ]}
                    >
                      <View style={styles.body}>
                        <Text style={[styles.label, { color: palette.ivoryWhite }]} numberOfLines={1}>
                          {uc.displayName || uc.name || uc.collection?.name || '—'}
                        </Text>
                        <Text style={[styles.hint, { color: palette.collectorTextMeta }]} numberOfLines={1}>
                          {(uc.ownedItemsCount ?? 0)}/{(uc.totalItemsCount ?? 0)} · {(uc.copiesCount ?? 1)}x
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={15} color={palette.collectorTextMeta} />
                    </TouchableOpacity>
                  ))}
                  {!collectionItems.length ? (
                    <Text style={[styles.emptyText, { color: palette.collectorTextMeta }]}>
                      {t('inspectorActions.pickerEmptyUserCollection')}
                    </Text>
                  ) : null}
                </ScrollView>
              )}
            </View>
          ) : null}

          {(mode === 'friend' || mode === 'clan') ? (
            <View style={styles.contentWrap}>
              {loadingRecipients ? (
                <View style={styles.centered}><ActivityIndicator color={palette.pastelGold} /></View>
              ) : (
                <ScrollView style={{ maxHeight: 320 }}>
                  {recipientRows.map((r, idx) => (
                    <TouchableOpacity
                      key={`${mode}:${r.actorId}`}
                      onPress={() => void selectRecipient(r.actorId)}
                      disabled={busy}
                      style={[
                        styles.pickRow,
                        idx > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: withAlpha(palette.collectorBorderSoft, 0.2) } : null,
                        { borderColor: withAlpha(palette.pastelGold, 0.38), backgroundColor: withAlpha(palette.pastelGold, 0.06), borderRadius: 12, marginBottom: 6, borderWidth: StyleSheet.hairlineWidth },
                      ]}
                    >
                      <View style={styles.body}>
                        <Text style={[styles.label, { color: palette.ivoryWhite }]} numberOfLines={1}>
                          {r.displayName}
                        </Text>
                        {r.subtitle ? (
                          <Text style={[styles.hint, { color: palette.collectorTextMeta }]} numberOfLines={1}>
                            {r.subtitle}
                          </Text>
                        ) : null}
                      </View>
                      <Ionicons name="chevron-forward" size={15} color={palette.collectorTextMeta} />
                    </TouchableOpacity>
                  ))}
                  {!recipientRows.length ? (
                    <Text style={[styles.emptyText, { color: palette.collectorTextMeta }]}>
                      {mode === 'friend'
                        ? t('inspectorActions.pickerEmptyFriend')
                        : t('inspectorActions.pickerEmptyClanMember')}
                    </Text>
                  ) : null}
                </ScrollView>
              )}
            </View>
          ) : null}

          {mode === 'qr' ? (
            <View style={styles.qrWrap}>
              <Text style={[styles.hint, { color: palette.collectorTextMeta, textAlign: 'center', marginBottom: 12 }]}>
                {assetType === 'USER_COLLECTION'
                  ? t('inspectorActions.qrSubtitleCollection')
                  : t('inspectorActions.qrSubtitleItem')}
              </Text>

              <View style={styles.qrBox}>
                {loadingQr ? (
                  <View style={styles.centered}>
                    <ActivityIndicator color={palette.pastelGold} />
                    <Text style={[styles.hint, { color: palette.collectorTextMeta, marginTop: 8 }]}>
                      {t('inspectorActions.qrIssuing')}
                    </Text>
                  </View>
                ) : qrError ? (
                  <View style={styles.centered}>
                    <Ionicons name="warning-outline" size={28} color={palette.destructive} />
                    <Text style={[styles.hint, { color: palette.destructive, textAlign: 'center', marginTop: 8 }]}>
                      {qrError}
                    </Text>
                  </View>
                ) : consumed ? (
                  <View style={styles.centered}>
                    <Ionicons name="checkmark-circle" size={42} color={palette.pastelGold} />
                    <Text style={[styles.hint, { color: palette.ivoryWhite, textAlign: 'center', marginTop: 8 }]}>
                      {t('inspectorActions.qrConsumed')}
                    </Text>
                  </View>
                ) : expired ? (
                  <View style={styles.centered}>
                    <Ionicons name="time-outline" size={30} color={palette.collectorTextMeta} />
                    <Text style={[styles.hint, { color: palette.collectorTextMeta, marginTop: 8 }]}>
                      {t('inspectorActions.qrExpired')}
                    </Text>
                  </View>
                ) : token ? (
                  <View style={styles.qrFrame}>
                    <QRCode value={token.jti} size={210} backgroundColor="#ffffff" color="#000000" />
                  </View>
                ) : null}
              </View>

              {token && !consumed && !expired && !loadingQr && !qrError ? (
                <Text style={[styles.countdown, { color: palette.pastelGold }]}>
                  {t('inspectorActions.qrExpiresIn').replace('{{seconds}}', String(secondsLeft))}
                </Text>
              ) : null}

              {(!consumed && (expired || qrError)) ? (
                <TouchableOpacity
                  onPress={() => void issueQr()}
                  style={[styles.regenBtn, { backgroundColor: palette.pastelGold }]}
                >
                  <Text style={[styles.regenText, { color: palette.background }]}>
                    {t('inspectorActions.qrRegenerate')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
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
    gap: 10,
  },
  title: {
    flex: 1,
    textAlign: 'center',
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
  error: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  contentWrap: {
    paddingHorizontal: 12,
    paddingTop: 2,
  },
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
  createText: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
  },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  emptyText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 18,
  },
  qrWrap: {
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 2,
  },
  qrBox: {
    width: 232,
    height: 232,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrFrame: {
    padding: 10,
    backgroundColor: '#ffffff',
    borderRadius: 12,
  },
  countdown: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.2,
    marginTop: 10,
  },
  regenBtn: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
  },
  regenText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
});
