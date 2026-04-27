import { WishlistTrackerButton } from '@/components/features/WishlistTracker.button';
import { Fonts, withAlpha } from '@/constants/globals';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { tradingApi, wikiApi } from '@collexionis/lib';
import type { DisplayCollection } from '@collexionis/lib/models';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '@/contexts/AuthContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

type Origin = { x: number; y: number } | null;

type CollectionInspectorProps = {
  visible: boolean;
  origin: Origin;
  collection: DisplayCollection | null;
  wishlistEntryId?: string;
  wishlistTrackerEnabled?: boolean;
  onWishlistChanged?: () => void;
  onClose: () => void;
};

export function CollectionInspector({
  visible,
  origin,
  collection,
  wishlistEntryId,
  wishlistTrackerEnabled,
  onWishlistChanged,
  onClose,
}: CollectionInspectorProps) {
  const palette = useThemePalette();
  const { user, actorId } = useAuth();
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [isAddingWishlist, setIsAddingWishlist] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [wishlistEntryIdState, setWishlistEntryIdState] = useState<string | null>(null);
  const [wishlistTrackerEnabledState, setWishlistTrackerEnabledState] = useState(false);

  const scale = useRef(new Animated.Value(0.92)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    translateX.setValue(0);
    translateY.setValue(origin ? 18 : 24);
    scale.setValue(1);
    opacity.setValue(0);

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.timing(translateX, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, origin, opacity, scale, translateX, translateY]);

  const commitWikiEdit = async (field: string) => {
    if (!collection?.id) { setEditingField(null); return; }
    try {
      await wikiApi.updateCollection(collection.id, { [field]: editValue });
    } catch {
      console.warn('No se pudo guardar el cambio de la coleccion');
    } finally {
      setEditingField(null);
    }
  };

  const startEdit = (field: string, current: string | undefined | null) => {
    setEditingField(field);
    setEditValue(current ?? '');
  };

  const imageUrl = collection?.imageUrl || collection?.primaryImageUrl || (collection?.inventoryPrimaryImageUrl as string | undefined);
  const nickname = collection?.nickname;
  const name = collection?.name || 'Colección';
  const manufacturer = collection?.publisherName || collection?.collection?.publisherName || collection?.collection?.publisher?.name;
  const year = collection?.year || collection?.collection?.year;
  const itemsCount = collection?.totalItemsCount || collection?.collection?.totalItems;
  const description = collection?.collection?.description;
  const rarity = collection?.rarity || collection?.collection?.rarity;
  const slug = (collection?.collection as any)?.slug;
  const tagName = collection?.collectionTagName || collection?.tagName || collection?.collection?.collectionTag?.name;
  const ownedItemsCount = collection?.ownedItemsCount;
  const completionPercentage = collection?.completionPercentage;
  const copiesCount = collection?.copiesCount;
  const missingItemsCount = collection?.missingItemsCount;
  const hasRelation = (ownedItemsCount != null && ownedItemsCount > 0) || (completionPercentage != null && completionPercentage > 0);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const userId = actorId || user?.id;
    const collectionId = String(collection?.id || '').trim();
    if (!userId || !collectionId) return;

    let cancelled = false;
    const hydrateWishlistState = async () => {
      if (wishlistEntryId) {
        if (!cancelled) {
          setWishlistEntryIdState(String(wishlistEntryId));
          setWishlistTrackerEnabledState(Boolean(wishlistTrackerEnabled));
        }
        return;
      }

      try {
        const check = await tradingApi.checkWishlistTarget(userId, 'collection', collectionId);
        if (!check?.inWishlist) {
          if (!cancelled) {
            setWishlistEntryIdState(null);
            setWishlistTrackerEnabledState(false);
          }
          return;
        }

        const rows = await tradingApi.getMyWishlistEntries(userId);
        const entry = rows.find((row: any) =>
          String(row?.targetType || '').toUpperCase() === 'COLLECTION' &&
          String(row?.targetId || '') === collectionId,
        );

        if (!cancelled) {
          setWishlistEntryIdState(entry ? String(entry.id) : null);
          setWishlistTrackerEnabledState(Boolean(entry?.trackerEnabled));
        }
      } catch {
        if (!cancelled) {
          setWishlistEntryIdState(null);
          setWishlistTrackerEnabledState(false);
        }
      }
    };

    void hydrateWishlistState();
    return () => {
      cancelled = true;
    };
  }, [visible, wishlistEntryId, wishlistTrackerEnabled, actorId, user?.id, collection?.id]);

  const handleAddToWishlist = async () => {
    if (isAddingWishlist) return;
    const userId = actorId || user?.id;
    const collectionId = String(collection?.id || '').trim();
    if (!userId || !collectionId) {
      setActionError('Debes iniciar sesión para agregar a wishlist');
      return;
    }

    try {
      setIsAddingWishlist(true);
      setActionError(null);
      const existing = await tradingApi.checkWishlistTarget(userId, 'collection', collectionId);
      if (!existing?.inWishlist) {
        const created = await tradingApi.addTargetToWishlistEntry(userId, 'collection', collectionId);
        const wishlistId = created?.id;
        if (wishlistId) {
          await tradingApi.updateWishlistTracker(wishlistId, userId, {
            trackerEnabled: true,
          });
          setWishlistEntryIdState(String(wishlistId));
          setWishlistTrackerEnabledState(true);
        }
      }
      onWishlistChanged?.();
      emitInventoryRefresh('wishlist');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo agregar a wishlist');
    } finally {
      setIsAddingWishlist(false);
    }
  };

  const handleRemoveFromWishlist = async () => {
    if (isAddingWishlist) return;
    const userId = actorId || user?.id;
    const entryId = String(wishlistEntryIdState || '').trim();
    if (!userId || !entryId) {
      setActionError('No se encontró registro de wishlist para eliminar');
      return;
    }

    try {
      setIsAddingWishlist(true);
      setActionError(null);
      await tradingApi.removeFromWishlist(entryId, userId);
      setWishlistEntryIdState(null);
      setWishlistTrackerEnabledState(false);
      onWishlistChanged?.();
      emitInventoryRefresh('wishlist');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo quitar de wishlist');
    } finally {
      setIsAddingWishlist(false);
    }
  };

  const handleToggleTracker = async () => {
    if (isAddingWishlist) return;
    const userId = actorId || user?.id;
    const entryId = String(wishlistEntryIdState || '').trim();
    if (!userId || !entryId) {
      setActionError('No se encontró registro de wishlist para actualizar tracker');
      return;
    }

    try {
      setIsAddingWishlist(true);
      setActionError(null);
      const next = !wishlistTrackerEnabledState;
      await tradingApi.updateWishlistTracker(entryId, userId, { trackerEnabled: next });
      setWishlistTrackerEnabledState(next);
      onWishlistChanged?.();
      emitInventoryRefresh('wishlist');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo actualizar tracker');
    } finally {
      setIsAddingWishlist(false);
    }
  };

  return (
    <Modal visible={visible} transparent onRequestClose={onClose} animationType="fade">
      <View style={styles.overlay} pointerEvents="box-none">
        <TouchableOpacity
          style={[styles.backdrop, { backgroundColor: withAlpha(palette.background, 0.72) }]}
          activeOpacity={1}
          onPress={onClose}
        />
        <Animated.View
          style={[
            styles.cardShell,
            {
              backgroundColor: palette.collectorSurface,
              borderColor: withAlpha(palette.collectorBorderSoft, 0.65),
              opacity,
              transform: [{ translateX }, { translateY }, { scale }],
            },
          ]}
        >

          {/* ── HEADER ── */}
          <View style={styles.headerMedia}>
            <TouchableOpacity
              style={styles.headerImagePressable}
              activeOpacity={0.9}
              onPress={() => { if (imageUrl) setImageViewerVisible(true); }}
            >
              {imageUrl ? (
                <Image source={{ uri: imageUrl }} style={styles.headerImage} resizeMode="cover" />
              ) : (
                <View style={[styles.headerPlaceholder, { backgroundColor: withAlpha(palette.obsidianBlack, 0.9) }]} />
              )}
            </TouchableOpacity>
            <View style={[styles.headerGradientTop, { backgroundColor: withAlpha(palette.obsidianBlack, 0.10) }]} />
            <View style={[styles.headerGradientBottom, { backgroundColor: withAlpha(palette.collectorSurface, 0.94) }]} />
            <View style={styles.headerTitles}>
              {nickname && (
                <Text style={[styles.headerEyebrow, { color: palette.pastelGold, fontFamily: Fonts.serifSemiBold }]}>
                  {nickname}
                </Text>
              )}
              <Text style={[styles.headerTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]} numberOfLines={2}>
                {name}
              </Text>
              <View style={[styles.headerRule, { backgroundColor: withAlpha(palette.pastelGold, 0.52) }]} />
            </View>
            <TouchableOpacity
              style={[styles.closeBtn, { backgroundColor: withAlpha(palette.obsidianBlack, 0.52), borderColor: withAlpha(palette.collectorBorderSoft, 0.45) }]}
              onPress={onClose}
              hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
            >
              <Ionicons name="close" size={15} color={palette.collectorTextMeta} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
            style={[styles.consolePanel, { borderTopColor: withAlpha(palette.collectorBorderSoft, 0.3) }]}
          >
            {/* ── ACCIONES ── */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Acciones</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />
              <View style={styles.actionRow}>
                {wishlistEntryIdState ? (
                  <>
                    <View style={styles.actionButton}>
                      <WishlistTrackerButton
                        enabled={wishlistTrackerEnabledState}
                        onPress={handleToggleTracker}
                        disabled={isAddingWishlist}
                      />
                    </View>
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: withAlpha(palette.destructive, 0.14), borderColor: withAlpha(palette.destructive, 0.45) }]}
                      onPress={handleRemoveFromWishlist}
                      disabled={isAddingWishlist}
                    >
                      <Text style={[styles.actionButtonText, { color: palette.destructive }]}>Quitar</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <TouchableOpacity
                    style={[styles.actionButton, { backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.7), borderColor: withAlpha(palette.collectorBorderSoft, 0.5) }]}
                    onPress={handleAddToWishlist}
                    disabled={isAddingWishlist}
                  >
                    <Text style={[styles.actionButtonText, { color: palette.ivoryWhite }]}>Wishlist</Text>
                  </TouchableOpacity>
                )}
              </View>
              {actionError ? <Text style={[styles.actionErrorText, { color: palette.destructive }]}>{actionError}</Text> : null}
            </View>

            {/* ── INFORMACIÓN ── */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Información</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

              {manufacturer ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Editorial / Fabricante</Text>
                  <Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]} numberOfLines={1}>{manufacturer}</Text>
                </View>
              ) : null}
              {year ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Año</Text>
                  <Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]}>{String(year)}</Text>
                </View>
              ) : null}
              {rarity ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Rareza</Text>
                  <Text style={[styles.fieldValue, { color: palette.pastelGold }]}>{rarity}</Text>
                </View>
              ) : null}
              {itemsCount != null ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Total ítems</Text>
                  <Text style={[styles.fieldValue, { color: palette.pastelGold }]}>{String(itemsCount)}</Text>
                </View>
              ) : null}
              {tagName ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Categoría</Text>
                  <Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]} numberOfLines={1}>{tagName}</Text>
                </View>
              ) : null}
              {slug ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Slug</Text>
                  <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.55) }]} numberOfLines={1}>{slug}</Text>
                </View>
              ) : null}
              {(collection?.id || collection?.collectionId) ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Collection ID</Text>
                  <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.38) }]} numberOfLines={1}>
                    {String(collection?.collectionId || collection?.id || '')}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* ── DESCRIPCIÓN ── */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Descripción</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />
              {editingField === 'description' ? (
                <TextInput
                  style={[styles.descriptionInput, { color: palette.collectorTextBody, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
                  value={editValue}
                  onChangeText={setEditValue}
                  onBlur={() => commitWikiEdit('description')}
                  onSubmitEditing={() => commitWikiEdit('description')}
                  autoFocus
                  multiline
                  returnKeyType="done"
                />
              ) : (
                <TouchableOpacity style={styles.descriptionEditTrigger} onPress={() => startEdit('description', description)}>
                  <Text style={[styles.descriptionText, { color: palette.collectorTextBody }]} numberOfLines={8}>
                    {description || '—'}
                  </Text>
                  <Ionicons name="pencil-outline" size={11} color={withAlpha(palette.collectorTextMeta, 0.8)} />
                </TouchableOpacity>
              )}
            </View>

            {/* ── MI RELACIÓN (si usuario tiene copias) ── */}
            {hasRelation && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Mi relación</Text>
                <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

                {copiesCount != null ? (
                  <View style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Copias</Text>
                    <Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]}>{String(copiesCount)}</Text>
                  </View>
                ) : null}
                {ownedItemsCount != null ? (
                  <View style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Ítems obtenidos</Text>
                    <Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]}>{String(ownedItemsCount)}</Text>
                  </View>
                ) : null}
                {missingItemsCount != null ? (
                  <View style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Faltantes</Text>
                    <Text style={[styles.fieldValue, { color: withAlpha(palette.pastelGold, 0.85) }]}>{String(missingItemsCount)}</Text>
                  </View>
                ) : null}
                {completionPercentage != null ? (
                  <View style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Completado</Text>
                    <Text style={[styles.fieldValue, { color: palette.pastelGold }]}>{String(completionPercentage)}%</Text>
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>

          {/* ── IMAGE VIEWER ── */}
          <Modal visible={imageViewerVisible} transparent animationType="fade" onRequestClose={() => setImageViewerVisible(false)}>
            <View style={styles.viewerOverlay}>
              <TouchableOpacity
                style={[styles.viewerBackdrop, { backgroundColor: withAlpha(palette.background, 0.78) }]}
                activeOpacity={1}
                onPress={() => setImageViewerVisible(false)}
              />
              <View style={[styles.viewerCard, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.card, 0.96) }]}>
                {imageUrl ? (
                  <Image source={{ uri: imageUrl }} style={styles.viewerImage} resizeMode="contain" />
                ) : (
                  <View style={[styles.viewerPlaceholder, { backgroundColor: withAlpha(palette.obsidianBlack, 0.55) }]}>
                    <Text style={[styles.viewerPlaceholderText, { color: palette.textSecondary }]}>Sin imagen</Text>
                  </View>
                )}
                <TouchableOpacity
                  style={[styles.viewerCloseButton, { borderColor: withAlpha(palette.collectorBorderSoft, 0.6), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.9) }]}
                  onPress={() => setImageViewerVisible(false)}
                >
                  <Text style={[styles.viewerCloseText, { color: palette.ivoryWhite }]}>Cerrar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  cardShell: {
    width: '94%',
    height: '86%',
    maxHeight: '86%',
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  /* ── Header ── */
  headerMedia: {
    height: 212,
    width: '100%',
  },
  headerImage: {
    width: '100%',
    height: '100%',
  },
  headerPlaceholder: {
    ...StyleSheet.absoluteFillObject,
  },
  headerGradientTop: {
    ...StyleSheet.absoluteFillObject,
  },
  headerGradientBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 148,
  },
  headerTitles: {
    position: 'absolute',
    left: 18,
    right: 58,
    bottom: 14,
    gap: 4,
  },
  headerEyebrow: {
    fontSize: 10,
    letterSpacing: 2.8,
    textTransform: 'uppercase',
  },
  headerTitle: {
    fontSize: 24,
    letterSpacing: 0.25,
    lineHeight: 30,
  },
  headerRule: {
    width: 36,
    height: 1.5,
    borderRadius: 99,
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  consolePanel: {
    borderTopWidth: 1,
  },
  body: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 10,
  },
  metaRail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  metaItem: {
    flex: 1,
    gap: 6,
  },
  metaTerm: {
    fontSize: 8.5,
    letterSpacing: 1.7,
    fontWeight: '700',
  },
  metaValue: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  metaDot: {
    width: 4,
    height: 4,
    borderRadius: 4,
    marginTop: 14,
  },
  rule: {
    height: 1,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  actionErrorText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  descriptionBlock: {
    gap: 9,
  },
  dataLabel: {
    fontSize: 8.5,
    letterSpacing: 1.7,
    fontWeight: '700',
  },
  dataValue: {
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '400',
    flexShrink: 1,
  },
  dataEditTrigger: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  dataInput: {
    fontSize: 14,
    lineHeight: 22,
    borderBottomWidth: 1,
    paddingVertical: 2,
    paddingHorizontal: 0,
  },
  section: { borderBottomWidth: 1, paddingHorizontal: 6, paddingVertical: 12, gap: 12 },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  sectionDivider: { height: 1 },
  fieldRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, minHeight: 26, alignItems: 'flex-start' },
  fieldLabel: { fontSize: 9.5, letterSpacing: 1.1, textTransform: 'uppercase', flex: 0.9, paddingTop: 2 },
  fieldValue: { fontSize: 12, fontWeight: '600', flex: 1.1, textAlign: 'right' },
  compactFieldValue: { fontFamily: 'monospace', letterSpacing: 0.1 },
  descriptionEditTrigger: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  descriptionText: { fontSize: 14, lineHeight: 22, fontWeight: '400', flexShrink: 1 },
  descriptionInput: { fontSize: 14, lineHeight: 22, borderBottomWidth: 1, paddingVertical: 2 },
  headerImagePressable: { width: '100%', height: '100%' },
  viewerOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  viewerBackdrop: { ...StyleSheet.absoluteFillObject },
  viewerCard: { width: '86%', maxHeight: '84%', borderWidth: 1, borderRadius: 18, overflow: 'hidden', padding: 12, gap: 10, alignItems: 'center' },
  viewerImage: { width: '100%', height: 320, borderRadius: 10 },
  viewerPlaceholder: { width: '100%', height: 320, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  viewerPlaceholderText: { fontSize: 14 },
  viewerCloseButton: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 9 },
  viewerCloseText: { fontSize: 13, fontWeight: '600' },
});

