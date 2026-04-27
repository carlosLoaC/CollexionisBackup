/**
 * ItemInspector
 *
 * Purely presentational component — receives typed props, renders UI.
 * ALL business logic lives in useItemInspector (mobile/common/hooks/useItemInspector.ts).
 *
 * Props use typed DisplayItem[] — no raw API responses, no readField fallbacks.
 */
import { WishlistTrackerButton } from '@/components/features/WishlistTracker.button';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Fonts, withAlpha } from '@/constants/globals';
import {
  useItemInspector,
  ITEM_STATUS_OPTIONS,
  ITEM_ACQUISITION_OPTIONS,
  ITEM_CONDITION_OPTIONS,
  type TemplateItem,
} from '@/common/hooks/useItemInspector';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useRef } from 'react';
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
import type { DisplayItem } from '@collexionis/lib/models';

// ─── Types ────────────────────────────────────────────────────────────────────

type Origin = { x: number; y: number } | null;

type ItemInspectorProps = {
  visible: boolean;
  origin: Origin;
  item: TemplateItem | null;
  copies: DisplayItem[];
  selectedCopyId?: string | null;
  hydratingCopy?: boolean;
  collectionName?: string;
  wishlistEntryId?: string | null;
  wishlistTrackerEnabled?: boolean;
  wishlistTargetId?: string;
  wishlistTargetType?: 'item' | 'itemVersion' | 'collection';
  onWishlistChanged?: () => void;
  onAddToCollection?: () => void;
  onClose: () => void;
};

// ─── Helpers (presentation only) ─────────────────────────────────────────────

function compactUrl(raw: string): string {
  if (raw.length <= 52) return raw;
  try {
    const url = new URL(raw);
    const path = url.pathname.length > 26 ? `...${url.pathname.slice(-26)}` : url.pathname;
    return `${url.host}${path}`;
  } catch {
    return `${raw.slice(0, 24)}...${raw.slice(-18)}`;
  }
}

function formatFieldValue(fieldKey: string, value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw || raw === 'none') return '—';
  const key = fieldKey.toLowerCase();
  const compact = key.includes('url') || key.includes('storagereference') || /^https?:\/\//i.test(raw);
  return compact ? compactUrl(raw) : raw;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function ItemInspector({
  visible,
  origin,
  item,
  copies,
  selectedCopyId,
  hydratingCopy,
  collectionName,
  wishlistEntryId,
  wishlistTrackerEnabled,
  wishlistTargetId,
  wishlistTargetType,
  onWishlistChanged,
  onAddToCollection,
  onClose,
}: ItemInspectorProps) {
  const palette = useThemePalette();

  // ── logic hook ────────────────────────────────────────────────────────────
  const insp = useItemInspector({
    visible, item, copies, selectedCopyId, hydratingCopy, collectionName,
    wishlistEntryId, wishlistTrackerEnabled, wishlistTargetId, wishlistTargetType,
    onWishlistChanged, onClose,
  });

  // ── animation ─────────────────────────────────────────────────────────────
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
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 140, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 0, duration: 220, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [visible, origin, opacity, scale, translateX, translateY]);

  const {
    activeCopy, copyIndex, hasMultipleCopies, cycleCopy,
    name, numberText, imageUrl, nickname, effectiveStatus,
    isOwned, isHydratingCopy, isWishlistMode,
    hasBasicInventory, hasValuation, canForTrade, canForSale, canForAuction,
    isLoading, actionError,
    updateStatus,
    inventoryDrafts, editingField, editValue, openInventoryEnum,
    setEditValue, setOpenInventoryEnum, startEdit, commitEdit, commitEnum,
    templateDrafts, templateEntityVersionId, templateEditingField, templateEditValue,
    setTemplateEditValue, startTemplateEdit, commitTemplateSuggestion,
    wishlistEntryId: wishlistEntryIdState, wishlistTrackerEnabled: wishlistTrackerEnabledState,
    addToWishlist, removeFromWishlist, toggleWishlistTracker,
    inventoryImages, localImageUrl,
    imageViewerVisible, setImageViewerVisible,
    headerMenuOpen, setHeaderMenuOpen,
    viewerInventoryMenuOpen, setViewerInventoryMenuOpen,
    viewerSuggestMenuOpen, setViewerSuggestMenuOpen,
    uploadingInventoryImage, uploadingSuggestedImage,
    pickAndUploadInventoryImage, pickAndUploadSuggestedImage,
    isDeleting, deleteConfirmVisible, setDeleteConfirmVisible, deleteItem,
    handleClose,
  } = insp;

  const displayImageUrl = localImageUrl || imageUrl || inventoryImages[0];

  const marketActions = [
    { status: 'ForTrade' as const, label: 'Trueque', canActivate: canForTrade },
    { status: 'ForSale' as const, label: 'Venta', canActivate: canForSale },
    { status: 'ForAuction' as const, label: 'Puja', canActivate: canForAuction },
  ];

  return (
    <Modal visible={visible} transparent onRequestClose={() => { void handleClose(); }} animationType="fade">
      <View style={styles.overlay} pointerEvents="box-none">
        <TouchableOpacity
          style={[styles.backdrop, { backgroundColor: withAlpha(palette.background, 0.72) }]}
          activeOpacity={1}
          onPress={() => { void handleClose(); }}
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
              onPress={() => { if (displayImageUrl) setImageViewerVisible(true); }}
            >
              {displayImageUrl ? (
                <Image source={{ uri: displayImageUrl }} style={styles.headerImage} resizeMode="cover" />
              ) : (
                <View style={[styles.headerPlaceholder, { backgroundColor: withAlpha(palette.obsidianBlack, 0.9) }]}>
                  {headerMenuOpen ? (
                    <View style={styles.headerInlineMenu}>
                      {(['library', 'camera'] as const).map((src) => (
                        <TouchableOpacity
                          key={src}
                          style={[styles.headerMenuOption, { borderColor: withAlpha(palette.pastelGold, 0.45), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.8) }]}
                          onPress={() => { setHeaderMenuOpen(false); void pickAndUploadInventoryImage(src); }}
                        >
                          <Ionicons name={src === 'library' ? 'images-outline' : 'camera-outline'} size={16} color={palette.ivoryWhite} />
                          <Text style={[styles.headerMenuOptionText, { color: palette.ivoryWhite }]}>{src === 'library' ? 'Galería' : 'Cámara'}</Text>
                        </TouchableOpacity>
                      ))}
                      <TouchableOpacity
                        style={[styles.headerMenuOption, { borderColor: withAlpha(palette.textSecondary, 0.25), backgroundColor: withAlpha(palette.background, 0.35) }]}
                        onPress={() => setHeaderMenuOpen(false)}
                      >
                        <Text style={[styles.headerMenuOptionText, { color: palette.textSecondary }]}>Cancelar</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={[styles.emptyAddButton, { borderColor: withAlpha(palette.pastelGold, 0.72), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.86) }]}
                      disabled={uploadingInventoryImage}
                      onPress={() => setHeaderMenuOpen(true)}
                    >
                      <Ionicons name="add" size={20} color={palette.pastelGold} />
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </TouchableOpacity>

            <LinearGradient
              colors={['transparent', withAlpha(palette.collectorSurface, 0.94)]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.headerGradient}
              pointerEvents="none"
            >
              <View style={styles.headerTitles}>
                {nickname ? (
                  <Text style={[styles.headerEyebrow, { color: palette.pastelGold, fontFamily: Fonts.serifSemiBold }]}>{nickname}</Text>
                ) : null}
                <Text style={[styles.headerTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]} numberOfLines={2}>{name}</Text>
                <View style={[styles.headerRule, { backgroundColor: withAlpha(palette.pastelGold, 0.52) }]} />
                {collectionName ? (
                  <Text style={[styles.headerBadge, { color: withAlpha(palette.ivoryWhite, 0.65), fontFamily: Fonts.serifSemiBold }]}>{collectionName}</Text>
                ) : null}
                {numberText ? (
                  <Text style={[styles.headerNumber, { color: withAlpha(palette.ivoryWhite, 0.55) }]}>#{numberText}</Text>
                ) : null}
              </View>
            </LinearGradient>

            {hasMultipleCopies && (
              <View style={[styles.copyNav, { backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.68) }]}>
                <TouchableOpacity onPress={() => cycleCopy('prev')} style={styles.copyButton} disabled={isLoading}>
                  <Ionicons name="chevron-back" size={16} color={palette.ivoryWhite} />
                </TouchableOpacity>
                <Text style={[styles.copyLabel, { color: palette.ivoryWhite }]}>{copyIndex + 1}/{copies.length}</Text>
                <TouchableOpacity onPress={() => cycleCopy('next')} style={styles.copyButton} disabled={isLoading}>
                  <Ionicons name="chevron-forward" size={16} color={palette.ivoryWhite} />
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              style={[styles.closeBtn, { backgroundColor: withAlpha(palette.obsidianBlack, 0.52), borderColor: withAlpha(palette.collectorBorderSoft, 0.45) }]}
              onPress={() => { void handleClose(); }}
              hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
            >
              <Ionicons name="close" size={15} color={palette.collectorTextMeta} />
            </TouchableOpacity>
          </View>

          {/* ── SCROLL BODY ── */}
          <ScrollView style={styles.consolePanel} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

            {/* ── ACCIONES ── */}
            <View style={[styles.section, { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Acciones</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

              {isOwned ? (
                <>
                  <View style={styles.actionRow}>
                    {marketActions.map((btn) => {
                      const isActive = effectiveStatus === btn.status;
                      const isDisabled = isLoading || (!isActive && !btn.canActivate);
                      return (
                        <TouchableOpacity
                          key={btn.status}
                          style={[
                            styles.actionButton,
                            {
                              flex: 1,
                              borderColor: isActive
                                ? withAlpha(palette.pastelGold, 0.72)
                                : isDisabled
                                  ? withAlpha(palette.collectorBorderSoft, 0.25)
                                  : withAlpha(palette.collectorBorderSoft, 0.5),
                              backgroundColor: isActive
                                ? withAlpha(palette.pastelGold, 0.16)
                                : withAlpha(palette.collectorSurfaceSoft, isDisabled ? 0.35 : 0.7),
                              opacity: isDisabled ? 0.5 : 1,
                            },
                          ]}
                          onPress={() => { void updateStatus(isActive ? 'Active' : btn.status); }}
                          disabled={isDisabled}
                        >
                          <Text style={[styles.actionButtonText, { color: isActive ? palette.pastelGold : isDisabled ? withAlpha(palette.collectorTextMeta, 0.5) : palette.collectorTextMeta }]}>
                            {btn.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {!hasBasicInventory && (
                    <Text style={[styles.gateHint, { color: withAlpha(palette.collectorTextMeta, 0.7) }]}>
                      Completa Condición y Tipo de adquisición para activar opciones de mercado.
                    </Text>
                  )}
                  {hasBasicInventory && !hasValuation && (
                    <Text style={[styles.gateHint, { color: withAlpha(palette.collectorTextMeta, 0.7) }]}>
                      Agrega un valor económico (Precio pagado o Valor estimado) para Venta y Puja.
                    </Text>
                  )}
                </>
              ) : (
                <View style={styles.actionRow}>
                  {onAddToCollection && (
                    <TouchableOpacity
                      style={[styles.actionButton, { flex: 1, backgroundColor: withAlpha(palette.pastelGold, 0.14), borderColor: withAlpha(palette.pastelGold, 0.52) }]}
                      onPress={onAddToCollection}
                      disabled={isLoading}
                    >
                      <Text style={[styles.actionButtonText, { color: palette.pastelGold }]}>Agregar</Text>
                    </TouchableOpacity>
                  )}
                  {wishlistEntryIdState ? (
                    <>
                      <View style={[styles.actionButton, { flex: 1 }]}>
                        <WishlistTrackerButton
                          enabled={wishlistTrackerEnabledState}
                          onPress={() => { void toggleWishlistTracker(); }}
                          disabled={isLoading}
                        />
                      </View>
                      <TouchableOpacity
                        style={[styles.actionButton, { flex: 1, backgroundColor: withAlpha(palette.destructive, 0.14), borderColor: withAlpha(palette.destructive, 0.45) }]}
                        onPress={() => { void removeFromWishlist(); }}
                        disabled={isLoading}
                      >
                        <Text style={[styles.actionButtonText, { color: palette.destructive }]}>Quitar</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <TouchableOpacity
                      style={[styles.actionButton, { flex: 1, backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.7), borderColor: withAlpha(palette.collectorBorderSoft, 0.5) }]}
                      onPress={() => { void addToWishlist(); }}
                      disabled={isLoading}
                    >
                      <Text style={[styles.actionButtonText, { color: palette.ivoryWhite }]}>Wishlist</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {actionError ? (
                <Text style={[styles.actionErrorText, { color: palette.destructive }]}>{actionError}</Text>
              ) : null}
            </View>

            {/* ── MI INVENTARIO ── */}
            {isOwned && !isWishlistMode && activeCopy && (
              <View style={[styles.section, { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
                <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Mi inventario</Text>
                <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

                {([
                  { key: 'status', label: 'Estado', options: ITEM_STATUS_OPTIONS },
                  { key: 'acquisitionType', label: 'Adquisición', options: ITEM_ACQUISITION_OPTIONS },
                  { key: 'condition', label: 'Condición', options: ITEM_CONDITION_OPTIONS },
                ] as const).map((row) => (
                  <View key={row.key}>
                    <View style={styles.fieldRow}>
                      <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                      <TouchableOpacity
                        style={[styles.enumButton, { borderColor: withAlpha(palette.collectorBorderSoft, 0.6), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.8) }]}
                        onPress={() => setOpenInventoryEnum(openInventoryEnum === row.key ? null : row.key)}
                      >
                        <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{inventoryDrafts[row.key] || '—'}</Text>
                        <Ionicons name="chevron-down" size={13} color={palette.pastelGold} />
                      </TouchableOpacity>
                    </View>
                    {openInventoryEnum === row.key && (
                      <View style={styles.enumList}>
                        {(row.options as readonly string[]).map((opt) => (
                          <TouchableOpacity key={opt} style={[styles.enumOption, { borderColor: withAlpha(palette.collectorBorderSoft, 0.55) }]} onPress={() => commitEnum(row.key, opt)}>
                            <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{opt}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                ))}

                {([
                  { key: 'nickname', label: 'Nickname' },
                  { key: 'quantity', label: 'Cantidad', keyboardType: 'decimal-pad' as const },
                  { key: 'pricePaid', label: 'Precio pagado', keyboardType: 'decimal-pad' as const },
                  { key: 'currency', label: 'Moneda' },
                  { key: 'currentEstimatedValue', label: 'Valor estimado', keyboardType: 'decimal-pad' as const },
                  { key: 'location', label: 'Ubicación' },
                  { key: 'storageReference', label: 'Ref. almacenamiento' },
                  { key: 'notes', label: 'Notas', multiline: true },
                  { key: 'specialCharacteristics', label: 'Características', multiline: true },
                ] as const).map((row) => (
                  <View key={row.key} style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                    {editingField === row.key ? (
                      <TextInput
                        style={[styles.editInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
                        value={editValue}
                        onChangeText={setEditValue}
                        onBlur={() => commitEdit(row.key)}
                        onSubmitEditing={() => commitEdit(row.key)}
                        autoFocus
                        keyboardType={(row as { keyboardType?: 'decimal-pad' | 'default' }).keyboardType ?? 'default'}
                        returnKeyType="done"
                        multiline={!!(row as { multiline?: boolean }).multiline}
                      />
                    ) : (
                      <TouchableOpacity style={styles.editTrigger} onPress={() => startEdit(row.key, inventoryDrafts[row.key])}>
                        <Text style={[styles.fieldValue, styles.compactFieldValue, { color: palette.ivoryWhite }]} numberOfLines={1} ellipsizeMode="middle">
                          {formatFieldValue(row.key, inventoryDrafts[row.key])}
                        </Text>
                        <Ionicons name="pencil-outline" size={11} color={withAlpha(palette.collectorTextMeta, 0.82)} />
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </View>
            )}

            {/* ── INFORMACIÓN DEL ITEM ── */}
            <View style={[styles.section, { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Información del item</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Slug</Text>
                <Text style={[styles.fieldValue, { color: withAlpha(palette.ivoryWhite, 0.45) }]} numberOfLines={1}>{templateDrafts.slug || '—'}</Text>
              </View>

              {([
                { key: 'name', label: 'Nombre' },
                { key: 'number', label: 'Número' },
                { key: 'description', label: 'Descripción', multiline: true },
                { key: 'imageUrl', label: 'Image URL' },
                { key: 'rarity', label: 'Rareza' },
                { key: 'subset', label: 'Subset' },
                { key: 'isChase', label: 'Is Chase' },
                { key: 'isPromo', label: 'Is Promo' },
                { key: 'isError', label: 'Is Error' },
              ] as const).map((row) => (
                <View key={row.key} style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                  {templateEditingField === row.key ? (
                    <TextInput
                      style={[styles.editInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
                      value={templateEditValue}
                      onChangeText={setTemplateEditValue}
                      onEndEditing={() => { void commitTemplateSuggestion(row.key, templateEditValue); }}
                      autoFocus
                      returnKeyType="done"
                      multiline={!!(row as { multiline?: boolean }).multiline}
                    />
                  ) : (
                    <TouchableOpacity style={styles.editTrigger} onPress={() => startTemplateEdit(row.key, templateDrafts[row.key])}>
                      <Text style={[styles.fieldValue, styles.compactFieldValue, { color: palette.ivoryWhite }]} numberOfLines={1} ellipsizeMode="middle">
                        {formatFieldValue(row.key, templateDrafts[row.key])}
                      </Text>
                      <Ionicons name="git-branch-outline" size={11} color={withAlpha(palette.pastelGold, 0.78)} />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>

            {/* ── VERSIÓN ── */}
            {templateEntityVersionId && (
              <View style={[styles.section, { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
                <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Versión</Text>
                <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />
                {([
                  { key: 'versionName', label: 'Nombre' },
                  { key: 'versionCode', label: 'Código' },
                  { key: 'colorVariant', label: 'Color / Variante' },
                  { key: 'finish', label: 'Acabado' },
                  { key: 'gradingService', label: 'Grading' },
                  { key: 'gradeValue', label: 'Grado' },
                  { key: 'estimatedValue', label: 'Valor estimado', keyboardType: 'decimal-pad' as const },
                  { key: 'autographDetails', label: 'Autógrafo', multiline: true },
                  { key: 'serialNumberRange', label: 'Serie' },
                ] as const).map((row) => (
                  <View key={row.key} style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                    {templateEditingField === row.key ? (
                      <TextInput
                        style={[styles.editInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
                        value={templateEditValue}
                        onChangeText={setTemplateEditValue}
                        onEndEditing={() => { void commitTemplateSuggestion(row.key, templateEditValue); }}
                        autoFocus
                        keyboardType={(row as { keyboardType?: 'decimal-pad' | 'default' }).keyboardType ?? 'default'}
                        returnKeyType="done"
                        multiline={!!(row as { multiline?: boolean }).multiline}
                      />
                    ) : (
                      <TouchableOpacity style={styles.editTrigger} onPress={() => startTemplateEdit(row.key, templateDrafts[row.key])}>
                        <Text style={[styles.fieldValue, styles.compactFieldValue, { color: palette.ivoryWhite }]} numberOfLines={1} ellipsizeMode="middle">
                          {formatFieldValue(row.key, templateDrafts[row.key])}
                        </Text>
                        <Ionicons name="git-branch-outline" size={11} color={withAlpha(palette.pastelGold, 0.78)} />
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </View>
            )}

            {/* ── COLECCIÓN ── */}
            <View style={[styles.section, { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Colección</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Nombre</Text>
                <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{collectionName || '—'}</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Collection ID</Text>
                <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.45) }]} numberOfLines={1}>
                  {item?.collectionId || activeCopy?.userCollectionId || '—'}
                </Text>
              </View>
              {(activeCopy?.publisherName || activeCopy?.item?.collection?.publisherName) ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Editorial</Text>
                  <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>
                    {activeCopy?.publisherName || activeCopy?.item?.collection?.publisherName}
                  </Text>
                </View>
              ) : null}
              {(activeCopy?.collectionTagName || activeCopy?.tagName || activeCopy?.item?.collection?.collectionTagName || activeCopy?.item?.collection?.collectionTag?.name) ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Categoría</Text>
                  <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>
                    {activeCopy?.collectionTagName || activeCopy?.tagName || activeCopy?.item?.collection?.collectionTagName || activeCopy?.item?.collection?.collectionTag?.name}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* ── DELETE ── */}
            {isOwned && activeCopy?.id && (
              <TouchableOpacity
                style={[styles.deleteButton, { borderColor: withAlpha(palette.destructive, 0.7), backgroundColor: withAlpha(palette.destructive, 0.2), opacity: isDeleting ? 0.6 : 1 }]}
                disabled={isDeleting}
                onPress={() => setDeleteConfirmVisible(true)}
              >
                <Ionicons name="trash-outline" size={16} color={palette.destructiveForeground} />
                <Text style={[styles.deleteButtonText, { color: palette.destructiveForeground }]}>Eliminar esta copia</Text>
              </TouchableOpacity>
            )}
          </ScrollView>

          {/* ── HYDRATION OVERLAY ── */}
          {isHydratingCopy && (
            <View style={styles.hydrationOverlay}>
              <BrandedLoader size="md" />
            </View>
          )}
        </Animated.View>

        {/* ── DELETE CONFIRM ── */}
        <Modal
          visible={deleteConfirmVisible}
          transparent
          animationType="fade"
          onRequestClose={() => { if (!isDeleting) setDeleteConfirmVisible(false); }}
        >
          <View style={styles.confirmOverlay}>
            <TouchableOpacity
              style={[styles.confirmBackdrop, { backgroundColor: withAlpha(palette.background, 0.74) }]}
              activeOpacity={1}
              disabled={isDeleting}
              onPress={() => { if (!isDeleting) setDeleteConfirmVisible(false); }}
            />
            <View style={[styles.confirmCard, { backgroundColor: palette.collectorSurface, borderColor: withAlpha(palette.collectorBorderSoft, 0.7) }]}>
              <Text style={[styles.confirmTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Eliminar copia</Text>
              <Text style={[styles.confirmMessage, { color: palette.collectorTextMeta }]}>Se eliminará esta copia del inventario. Esta acción no se puede deshacer.</Text>
              <View style={styles.confirmActions}>
                <TouchableOpacity
                  style={[styles.confirmSecondaryButton, { borderColor: withAlpha(palette.collectorBorderSoft, 0.6), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.7) }]}
                  disabled={isDeleting}
                  onPress={() => setDeleteConfirmVisible(false)}
                >
                  <Text style={[styles.confirmSecondaryText, { color: palette.ivoryWhite }]}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmPrimaryButton, { borderColor: withAlpha(palette.destructive, 0.7), backgroundColor: withAlpha(palette.destructive, 0.24), opacity: isDeleting ? 0.6 : 1 }]}
                  disabled={isDeleting}
                  onPress={() => { void deleteItem(); }}
                >
                  <Text style={[styles.confirmPrimaryText, { color: palette.destructiveForeground }]}>{isDeleting ? 'Eliminando...' : 'Eliminar'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* ── IMAGE VIEWER ── */}
        <Modal
          visible={imageViewerVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setImageViewerVisible(false)}
        >
          <View style={styles.viewerOverlay}>
            <TouchableOpacity
              style={[styles.viewerBackdrop, { backgroundColor: withAlpha(palette.background, 0.78) }]}
              activeOpacity={1}
              onPress={() => setImageViewerVisible(false)}
            />
            <View style={[styles.viewerCard, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.card, 0.96) }]}>
              {displayImageUrl ? (
                <Image source={{ uri: displayImageUrl }} style={styles.viewerImage} resizeMode="contain" />
              ) : (
                <View style={[styles.viewerPlaceholder, { backgroundColor: withAlpha(palette.obsidianBlack, 0.55) }]}>
                  <Text style={[styles.viewerPlaceholderText, { color: palette.textSecondary }]}>Sin imagen</Text>
                </View>
              )}

              <TouchableOpacity
                style={[styles.viewerSuggestButton, { borderColor: withAlpha(palette.pastelGold, 0.55), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.9) }]}
                disabled={uploadingSuggestedImage || uploadingInventoryImage}
                onPress={() => { setViewerSuggestMenuOpen(true); setViewerInventoryMenuOpen(false); }}
              >
                <Text style={[styles.viewerSuggestButtonText, { color: palette.ivoryWhite }]}>
                  {uploadingSuggestedImage ? 'Subiendo...' : 'Sugerir imagen'}
                </Text>
              </TouchableOpacity>

              {isOwned && (
                <TouchableOpacity
                  style={[styles.viewerPlusButton, { borderColor: withAlpha(palette.pastelGold, 0.88), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.95) }]}
                  disabled={uploadingInventoryImage || uploadingSuggestedImage}
                  onPress={() => { setViewerInventoryMenuOpen(true); setViewerSuggestMenuOpen(false); }}
                >
                  <Ionicons name={uploadingInventoryImage ? 'hourglass-outline' : 'add'} size={20} color={palette.pastelGold} />
                </TouchableOpacity>
              )}

              {viewerInventoryMenuOpen && (
                <View style={[styles.viewerInlineMenu, { backgroundColor: withAlpha(palette.card, 0.97), borderColor: withAlpha(palette.uiListBorder, 0.7) }]}>
                  {(['library', 'camera'] as const).map((src, idx, arr) => (
                    <TouchableOpacity
                      key={src}
                      style={[styles.viewerMenuOption, { borderBottomColor: withAlpha(palette.uiListBorder, 0.4), borderBottomWidth: idx < arr.length - 1 ? 0.5 : 0 }]}
                      onPress={() => { setViewerInventoryMenuOpen(false); void pickAndUploadInventoryImage(src); }}
                    >
                      <Ionicons name={src === 'library' ? 'images-outline' : 'camera-outline'} size={15} color={palette.ivoryWhite} />
                      <Text style={[styles.viewerMenuOptionText, { color: palette.ivoryWhite }]}>{src === 'library' ? 'Galería' : 'Cámara'}</Text>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity style={[styles.viewerMenuOption, { borderBottomWidth: 0 }]} onPress={() => setViewerInventoryMenuOpen(false)}>
                    <Text style={[styles.viewerMenuOptionText, { color: palette.textSecondary }]}>Cancelar</Text>
                  </TouchableOpacity>
                </View>
              )}

              {viewerSuggestMenuOpen && (
                <View style={[styles.viewerInlineMenu, { backgroundColor: withAlpha(palette.card, 0.97), borderColor: withAlpha(palette.uiListBorder, 0.7) }]}>
                  {(['library', 'camera'] as const).map((src, idx, arr) => (
                    <TouchableOpacity
                      key={src}
                      style={[styles.viewerMenuOption, { borderBottomColor: withAlpha(palette.uiListBorder, 0.4), borderBottomWidth: idx < arr.length - 1 ? 0.5 : 0 }]}
                      onPress={() => { setViewerSuggestMenuOpen(false); void pickAndUploadSuggestedImage(src); }}
                    >
                      <Ionicons name={src === 'library' ? 'images-outline' : 'camera-outline'} size={15} color={palette.ivoryWhite} />
                      <Text style={[styles.viewerMenuOptionText, { color: palette.ivoryWhite }]}>{src === 'library' ? 'Galería' : 'Cámara'}</Text>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity style={[styles.viewerMenuOption, { borderBottomWidth: 0 }]} onPress={() => setViewerSuggestMenuOpen(false)}>
                    <Text style={[styles.viewerMenuOptionText, { color: palette.textSecondary }]}>Cancelar</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  backdrop: { ...StyleSheet.absoluteFillObject },
  cardShell: {
    width: '94%',
    height: '86%',
    maxHeight: '86%',
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'column',
  },
  headerMedia: { height: 212, width: '100%' },
  headerImagePressable: { width: '100%', height: '100%' },
  headerImage: { width: '100%', height: '100%' },
  headerPlaceholder: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  emptyAddButton: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerGradient: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 148, justifyContent: 'flex-end', paddingHorizontal: 18, paddingBottom: 14 },
  headerTitles: { gap: 4 },
  headerEyebrow: { fontSize: 9, letterSpacing: 2.2, textTransform: 'uppercase' },
  headerTitle: { fontSize: 24, letterSpacing: 0.25, lineHeight: 30 },
  headerRule: { width: 36, height: 1.5, borderRadius: 99 },
  headerBadge: { fontSize: 9, letterSpacing: 1.4, textTransform: 'uppercase' },
  headerNumber: { fontSize: 11, letterSpacing: 0.5 },
  copyNav: { position: 'absolute', right: 14, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 14 },
  copyButton: { paddingHorizontal: 3, paddingVertical: 2 },
  copyLabel: { fontSize: 11, fontWeight: '600' },
  closeBtn: { position: 'absolute', top: 12, right: 12, width: 30, height: 30, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerInlineMenu: { gap: 8, paddingHorizontal: 16 },
  headerMenuOption: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, borderWidth: 1 },
  headerMenuOptionText: { fontSize: 13, fontWeight: '600' },
  consolePanel: { flex: 1 },
  content: { paddingHorizontal: 16, paddingVertical: 12, gap: 3 },
  section: { borderBottomWidth: 1, paddingHorizontal: 6, paddingVertical: 12, gap: 12 },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  sectionDivider: { height: 1 },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionButton: { borderRadius: 12, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  actionButtonText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  actionErrorText: { fontSize: 12, fontWeight: '600', lineHeight: 16 },
  gateHint: { fontSize: 11, lineHeight: 16, fontStyle: 'italic' },
  fieldRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, minHeight: 28, alignItems: 'flex-start' },
  fieldLabel: { fontSize: 9.5, letterSpacing: 1.2, textTransform: 'uppercase', flex: 0.8, paddingTop: 3 },
  fieldValue: { fontSize: 12, fontWeight: '600', flex: 1.2, textAlign: 'right' },
  compactFieldValue: { fontFamily: 'monospace', letterSpacing: 0.1 },
  enumButton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  enumList: { gap: 4, paddingLeft: 8 },
  enumOption: { borderWidth: 0.5, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  editTrigger: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1.2, justifyContent: 'flex-end' },
  editInput: { fontSize: 12, borderBottomWidth: 1, paddingVertical: 3, paddingHorizontal: 4, flex: 1.2, textAlign: 'right' },
  deleteButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingVertical: 11, marginTop: 8 },
  deleteButtonText: { fontSize: 13, fontWeight: '700' },
  confirmOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  confirmBackdrop: { ...StyleSheet.absoluteFillObject },
  confirmCard: { width: '82%', borderWidth: 1, borderRadius: 18, padding: 22, gap: 14 },
  confirmTitle: { fontSize: 17, fontWeight: '700' },
  confirmMessage: { fontSize: 13, lineHeight: 20 },
  confirmActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  confirmSecondaryButton: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  confirmSecondaryText: { fontSize: 13, fontWeight: '600' },
  confirmPrimaryButton: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  confirmPrimaryText: { fontSize: 13, fontWeight: '700' },
  hydrationOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', zIndex: 30 },
  viewerOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  viewerBackdrop: { ...StyleSheet.absoluteFillObject },
  viewerCard: { width: '86%', maxHeight: '84%', borderWidth: 1, borderRadius: 18, overflow: 'hidden', padding: 12, gap: 10, alignItems: 'center' },
  viewerImage: { width: '100%', height: 320, borderRadius: 10 },
  viewerPlaceholder: { width: '100%', height: 320, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  viewerPlaceholderText: { fontSize: 14 },
  viewerSuggestButton: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 9 },
  viewerSuggestButtonText: { fontSize: 12, fontWeight: '600' },
  viewerPlusButton: { position: 'absolute', bottom: 52, right: 18, width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  viewerInlineMenu: { position: 'absolute', bottom: 100, right: 16, borderWidth: 1, borderRadius: 12, overflow: 'hidden', minWidth: 140 },
  viewerMenuOption: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  viewerMenuOptionText: { fontSize: 13, fontWeight: '600' },
});
