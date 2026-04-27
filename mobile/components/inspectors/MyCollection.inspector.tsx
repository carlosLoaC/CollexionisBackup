import { useMyCollectionInspector } from '@/common/hooks/useMyCollectionInspector';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Fonts, withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import type { DisplayCollection } from '@collexionis/lib/models';
import Ionicons from '@expo/vector-icons/Ionicons';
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

type LegacyCollection = DisplayCollection & {
  [key: string]: unknown;
  Id?: string;
  Collection?: {
    Name?: string;
    Slug?: string;
    Description?: string;
    ImageUrl?: string;
    PrimaryImageUrl?: string;
    Year?: number;
    TotalItems?: number;
    Rarity?: string;
  };
  collectionName?: string;
  itemsCount?: number;
  totalItems?: number;
  totalCount?: number;
  valueSummary?: {
    totalPricePaid?: number;
    totalEstimatedValue?: number;
  };
};

interface MyCollectionInspectorProps {
  visible: boolean;
  userCollectionId: string | null;
  collectionId?: string | null;
  copies?: LegacyCollection[];
  selectedCopyId?: string | null;
  origin: Origin;
  onClose: () => void;
}

const COLLECTION_ACQUISITION_OPTIONS = [
  'Purchase', 'Trade', 'Gift', 'Reward', 'PackOpening', 'Inheritance', 'Promotion', 'ManualEntry',
] as const;

const COLLECTION_CONDITION_OPTIONS = [
  'FactorySealed', 'Mint', 'NearMint', 'Excellent', 'VeryGood', 'Good', 'Fair', 'Poor', 'Damaged',
] as const;

function formatInspectorValue(fieldKey: string, value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '—';
  const key = fieldKey.toLowerCase();
  if (key.includes('url') && raw.length > 50) {
    try {
      const url = new URL(raw);
      return `${url.host}${url.pathname.length > 26 ? `...${url.pathname.slice(-26)}` : url.pathname}`;
    } catch {
      return `${raw.slice(0, 24)}...${raw.slice(-18)}`;
    }
  }
  return raw;
}

function extractImageUrls(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((entry) => {
        if (typeof entry === 'string') return entry.trim();
        if (entry && typeof entry === 'object' && typeof (entry as { url?: unknown }).url === 'string') {
          return String((entry as { url?: unknown }).url).trim();
        }
        return '';
      })
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed?.images)) {
        return parsed.images.filter((entry: unknown) => typeof entry === 'string').map((entry: string) => entry.trim()).filter(Boolean);
      }
    } catch {
      return value.split(/[\n,]/).map((part) => part.trim()).filter(Boolean);
    }
  }
  return [];
}

export function MyCollectionInspector({
  visible,
  userCollectionId,
  collectionId,
  copies,
  selectedCopyId,
  origin,
  onClose,
}: MyCollectionInspectorProps) {
  const palette = useThemePalette();

  const hook = useMyCollectionInspector({
    visible,
    userCollectionId,
    collectionId,
    copies: (copies as DisplayCollection[]) || [],
    selectedCopyId,
    onClose,
  });

  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [openInventoryEnum, setOpenInventoryEnum] = useState<string | null>(null);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);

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

  const activeCopy = hook.activeCopy as LegacyCollection | null;
  const collection = ((activeCopy as any)?.collection || (activeCopy as any)?.Collection || {}) as LegacyCollection['Collection'] & Record<string, unknown>;

  const imageCandidates = [
    activeCopy?.imageUrl,
    (collection?.PrimaryImageUrl as string | undefined),
    (collection?.ImageUrl as string | undefined),
    ...(extractImageUrls((activeCopy as any)?.inventoryImages || (activeCopy as any)?.storageReference)),
  ].filter((u): u is string => Boolean(u && u.trim()));
  const imageUrl = imageCandidates[0];

  const title =
    (activeCopy?.displayName && String(activeCopy.displayName).trim()) ||
    (activeCopy?.name && String(activeCopy.name).trim()) ||
    (collection?.Name && String(collection.Name).trim()) ||
    'Coleccion';

  const templateCollectionName =
    (collection?.Name && String(collection.Name).trim()) ||
    (activeCopy?.collection?.name && String(activeCopy.collection.name).trim()) ||
    title;

  const subtitle =
    (activeCopy?.collectionTagName && String(activeCopy.collectionTagName).trim()) ||
    (activeCopy?.tagName && String(activeCopy.tagName).trim()) ||
    (activeCopy?.publisherName && String(activeCopy.publisherName).trim()) ||
    '';

  const headerSecondary = (activeCopy?.nickname && String(activeCopy.nickname).trim()) || '';
  const headerTertiary = templateCollectionName;

  const itemsOwned = Number((activeCopy as any)?.ownedItemsCount ?? 0);
  const itemsTotal = Number(
    (activeCopy as any)?.totalItemsCount ??
    (activeCopy as any)?.totalItems ??
    (activeCopy as any)?.itemsCount ??
    (activeCopy as any)?.totalCount ??
    (collection?.TotalItems ?? 0),
  );
  const completion = Number((activeCopy as any)?.completionPercentage ?? 0);

  const marketActions = [
    { type: 'TRADE' as const, status: 'ForTrade', label: 'Trueque', enabled: hook.canForTrade },
    { type: 'SALE' as const, status: 'ForSale', label: 'Venta', enabled: hook.canForSale },
    { type: 'AUCTION' as const, status: 'ForAuction', label: 'Puja', enabled: hook.canForAuction },
  ];

  const inventoryRows = [
    { key: 'nickname', label: 'Nickname' },
    { key: 'pricePaid', label: 'Precio pagado' },
    { key: 'currency', label: 'Moneda' },
    { key: 'currentEstimatedValue', label: 'Valor estimado' },
    { key: 'location', label: 'Ubicacion' },
    { key: 'storageReference', label: 'Ref. almacenamiento' },
    { key: 'notes', label: 'Notas' },
    { key: 'specialCharacteristics', label: 'Caracteristicas' },
  ] as const;

  const startEdit = (field: string, value: unknown) => {
    setEditingField(field);
    setEditValue(String(value ?? ''));
  };

  const commitEdit = () => {
    if (!editingField) return;
    hook.setInventoryDraft(editingField, editValue);
    setEditingField(null);
    setEditValue('');
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { void hook.handleClose(); }}>
      <View style={styles.overlay} pointerEvents="box-none">
        <TouchableOpacity
          style={[styles.backdrop, { backgroundColor: withAlpha(palette.background, 0.72) }]}
          activeOpacity={1}
          onPress={() => { void hook.handleClose(); }}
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
          <View style={styles.headerMedia}>
            <TouchableOpacity style={styles.headerImagePressable} activeOpacity={0.9} onPress={() => imageUrl && setImageViewerVisible(true)}>
              {imageUrl ? (
                <Image source={{ uri: imageUrl }} style={styles.headerImage} resizeMode="cover" />
              ) : (
                <View style={[styles.headerPlaceholder, { backgroundColor: withAlpha(palette.obsidianBlack, 0.9) }]}>
                  <Ionicons name="albums-outline" size={24} color={withAlpha(palette.ivoryWhite, 0.6)} />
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
                {headerSecondary ? <Text style={[styles.headerBannerPrimary, { color: withAlpha(palette.ivoryWhite, 0.8), fontFamily: Fonts.sans }]} numberOfLines={1}>{headerSecondary}</Text> : null}
                <View style={[styles.headerRule, { backgroundColor: withAlpha(palette.pastelGold, 0.52) }]} />
                <Text style={[styles.headerBannerSecondary, { color: withAlpha(palette.ivoryWhite, 0.62), fontFamily: Fonts.sans }]} numberOfLines={1}>{headerTertiary}</Text>
              </View>
            </LinearGradient>

            {hook.copiesList.length > 1 && (
              <View style={[styles.copyNav, { backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.68) }]}>
                <TouchableOpacity
                  onPress={() => hook.setCopyIndex((hook.copyIndex - 1 + hook.copiesList.length) % hook.copiesList.length)}
                  style={styles.copyButton}
                  disabled={hook.isLoading}
                >
                  <Ionicons name="chevron-back" size={16} color={palette.ivoryWhite} />
                </TouchableOpacity>
                <Text style={[styles.copyLabel, { color: palette.ivoryWhite }]}>{hook.copyIndex + 1}/{hook.copiesList.length}</Text>
                <TouchableOpacity
                  onPress={() => hook.setCopyIndex((hook.copyIndex + 1) % hook.copiesList.length)}
                  style={styles.copyButton}
                  disabled={hook.isLoading}
                >
                  <Ionicons name="chevron-forward" size={16} color={palette.ivoryWhite} />
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              style={[styles.closeBtn, { backgroundColor: withAlpha(palette.obsidianBlack, 0.52), borderColor: withAlpha(palette.collectorBorderSoft, 0.45) }]}
              onPress={() => { void hook.handleClose(); }}
            >
              <Ionicons name="close" size={15} color={palette.collectorTextMeta} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.consolePanel} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={[styles.section, { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Acciones</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

              <View style={styles.actionRow}>
                {marketActions.map((btn) => {
                  const isActive = hook.activeStatus === btn.status;
                  const disabled = hook.isLoading || (!isActive && !btn.enabled);
                  return (
                    <TouchableOpacity
                      key={btn.type}
                      style={[
                        styles.actionButton,
                        {
                          flex: 1,
                          borderColor: isActive
                            ? withAlpha(palette.pastelGold, 0.72)
                            : disabled
                              ? withAlpha(palette.collectorBorderSoft, 0.25)
                              : withAlpha(palette.collectorBorderSoft, 0.5),
                          backgroundColor: isActive
                            ? withAlpha(palette.pastelGold, 0.16)
                            : withAlpha(palette.collectorSurfaceSoft, disabled ? 0.35 : 0.7),
                          opacity: disabled ? 0.5 : 1,
                        },
                      ]}
                      onPress={() => hook.updateMarketType(btn.type, isActive)}
                      disabled={disabled}
                    >
                      <Text style={[styles.actionButtonText, { color: isActive ? palette.pastelGold : palette.collectorTextMeta }]}>{btn.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {!hook.hasBasicInventory && (
                <Text style={[styles.gateHint, { color: withAlpha(palette.collectorTextMeta, 0.7) }]}>
                  Completa condicion y tipo de adquisicion para activar mercado.
                </Text>
              )}
              {hook.hasBasicInventory && !hook.hasMarketValuation && (
                <Text style={[styles.gateHint, { color: withAlpha(palette.collectorTextMeta, 0.7) }]}>
                  Agrega valor economico para habilitar Venta y Puja.
                </Text>
              )}
              {hook.actionError ? (
                <Text style={[styles.actionErrorText, { color: palette.destructive }]}>{hook.actionError}</Text>
              ) : null}
            </View>

            <View style={[styles.section, { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Mi inventario</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Estado</Text>
                <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{hook.activeStatus || 'Active'}</Text>
              </View>

              {([
                { key: 'acquisitionType', label: 'Adquisicion', options: COLLECTION_ACQUISITION_OPTIONS },
                { key: 'condition', label: 'Condicion', options: COLLECTION_CONDITION_OPTIONS },
              ] as const).map((row) => (
                <View key={row.key}>
                  <View style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                    <TouchableOpacity
                      style={[styles.enumButton, { borderColor: withAlpha(palette.collectorBorderSoft, 0.6), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.8) }]}
                      onPress={() => setOpenInventoryEnum(openInventoryEnum === row.key ? null : row.key)}
                    >
                      <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{hook.inventoryDrafts[row.key] || '—'}</Text>
                      <Ionicons name="chevron-down" size={13} color={palette.pastelGold} />
                    </TouchableOpacity>
                  </View>
                  {openInventoryEnum === row.key && (
                    <View style={styles.enumList}>
                      {(row.options as readonly string[]).map((opt) => (
                        <TouchableOpacity
                          key={opt}
                          style={[styles.enumOption, { borderColor: withAlpha(palette.collectorBorderSoft, 0.55) }]}
                          onPress={() => {
                            hook.setInventoryDraft(row.key, opt);
                            setOpenInventoryEnum(null);
                          }}
                        >
                          <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{opt}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              ))}

              {inventoryRows.map((row) => (
                <View key={row.key} style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                  {editingField === row.key ? (
                    <TextInput
                      style={[styles.editInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
                      value={editValue}
                      onChangeText={setEditValue}
                      onBlur={commitEdit}
                      onSubmitEditing={commitEdit}
                      autoFocus
                      returnKeyType="done"
                      multiline={row.key === 'notes' || row.key === 'specialCharacteristics'}
                    />
                  ) : (
                    <TouchableOpacity style={styles.editTrigger} onPress={() => startEdit(row.key, hook.inventoryDrafts[row.key])}>
                      <Text style={[styles.fieldValue, styles.compactFieldValue, { color: palette.ivoryWhite }]} numberOfLines={1} ellipsizeMode="middle">
                        {formatInspectorValue(row.key, hook.inventoryDrafts[row.key])}
                      </Text>
                      <Ionicons name="pencil-outline" size={11} color={withAlpha(palette.collectorTextMeta, 0.82)} />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>

            <View style={[styles.section, { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Coleccion</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Nombre</Text>
                <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>{title}</Text>
              </View>
              {subtitle ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Tag / Editorial</Text>
                  <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>{subtitle}</Text>
                </View>
              ) : null}
              {activeCopy?.publisherName ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Editorial</Text>
                  <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>{activeCopy.publisherName}</Text>
                </View>
              ) : null}
              {(activeCopy?.collectionTagName || activeCopy?.tagName) ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Categoria</Text>
                  <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>{activeCopy?.collectionTagName || activeCopy?.tagName}</Text>
                </View>
              ) : null}
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Ano</Text>
                <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>
                  {Number(collection?.Year ?? activeCopy?.year ?? 0) > 0 ? String(collection?.Year ?? activeCopy?.year) : '—'}
                </Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Rareza</Text>
                <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>
                  {formatInspectorValue('rarity', (collection?.Rarity as string | undefined) || activeCopy?.rarity)}
                </Text>
              </View>
              {(collection?.Description || activeCopy?.collection?.description) ? (
                <View style={[styles.fieldRow, { alignItems: 'flex-start' }]}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Descripcion</Text>
                  <Text style={[styles.fieldValue, { color: withAlpha(palette.ivoryWhite, 0.75), textAlign: 'right', lineHeight: 18, flexShrink: 1 }]} numberOfLines={5}>
                    {String(collection?.Description || activeCopy?.collection?.description || '')}
                  </Text>
                </View>
              ) : null}
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Slug</Text>
                <Text style={[styles.fieldValue, styles.compactFieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>
                  {formatInspectorValue('slug', (collection?.Slug as string | undefined) || (activeCopy as any)?.slug)}
                </Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Collection ID</Text>
                <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.45) }]} numberOfLines={1}>
                  {hook.resolvedCollectionId || '—'}
                </Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>UserCollection ID</Text>
                <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.45) }]} numberOfLines={1}>
                  {hook.resolvedUserCollectionId || '—'}
                </Text>
              </View>
            </View>

            <View style={[styles.section, { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Progreso</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Copias</Text>
                <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{hook.copiesList.length || 1}</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Obtenidos / Total</Text>
                <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{itemsOwned} / {itemsTotal || 0}</Text>
              </View>
              {Number((activeCopy as any)?.missingItemsCount) > 0 ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Faltantes</Text>
                  <Text style={[styles.fieldValue, { color: withAlpha(palette.pastelGold, 0.85) }]}>{String((activeCopy as any).missingItemsCount)}</Text>
                </View>
              ) : null}
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Completado</Text>
                <Text style={[styles.fieldValue, { color: palette.pastelGold }]}>{Number.isFinite(completion) ? completion : 0}%</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Valor pagado</Text>
                <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>
                  {formatInspectorValue('totalPricePaid', (activeCopy as any)?.valueSummary?.totalPricePaid)}
                </Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Valor estimado</Text>
                <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>
                  {formatInspectorValue('totalEstimatedValue', (activeCopy as any)?.valueSummary?.totalEstimatedValue)}
                </Text>
              </View>
            </View>

            {/* ── MERCADO ── */}
            {(hook.activeStatus === 'ForSale' || hook.activeStatus === 'ForAuction') && (
              <View style={[styles.section, { borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
                <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>Mercado activo</Text>
                <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Tipo</Text>
                  <Text style={[styles.fieldValue, { color: palette.pastelGold }]}>
                    {hook.activeStatus === 'ForSale' ? 'Venta' : 'Puja/Subasta'}
                  </Text>
                </View>
                {(activeCopy as any)?.marketStatus?.salePrice != null ? (
                  <View style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Precio de venta</Text>
                    <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>
                      {String((activeCopy as any).marketStatus.salePrice)} {hook.inventoryDrafts.currency || ''}
                    </Text>
                  </View>
                ) : null}
                {(activeCopy as any)?.marketStatus?.auctionMinimum != null ? (
                  <View style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Puja minima</Text>
                    <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>
                      {String((activeCopy as any).marketStatus.auctionMinimum)} {hook.inventoryDrafts.currency || ''}
                    </Text>
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>

          {hook.isLoading && (
            <View style={styles.hydrationOverlay}>
              <BrandedLoader size="md" />
            </View>
          )}
        </Animated.View>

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
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
}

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
  headerGradient: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 148, justifyContent: 'flex-end', paddingHorizontal: 18, paddingBottom: 14 },
  headerTitles: { gap: 4 },
  headerBannerPrimary: { fontSize: 15, letterSpacing: 0.2, lineHeight: 19, fontWeight: '600' },
  headerRule: { width: 36, height: 1.5, borderRadius: 99 },
  headerBannerSecondary: { fontSize: 12, letterSpacing: 0.3, lineHeight: 16, fontWeight: '500' },
  copyNav: { position: 'absolute', right: 14, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 14 },
  copyButton: { paddingHorizontal: 3, paddingVertical: 2 },
  copyLabel: { fontSize: 11, fontWeight: '600' },
  closeBtn: { position: 'absolute', top: 12, right: 12, width: 30, height: 30, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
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
  hydrationOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', zIndex: 30 },
  viewerOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  viewerBackdrop: { ...StyleSheet.absoluteFillObject },
  viewerCard: { width: '86%', maxHeight: '84%', borderWidth: 1, borderRadius: 18, overflow: 'hidden', padding: 12, gap: 10, alignItems: 'center' },
  viewerImage: { width: '100%', height: 320, borderRadius: 10 },
  viewerPlaceholder: { width: '100%', height: 320, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  viewerPlaceholderText: { fontSize: 14 },
});
