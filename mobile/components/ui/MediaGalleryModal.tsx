/**
 * MediaGalleryModal — generic carousel + upload action bar.
 *
 * Reusable for inspectors (Item, Collection, Wiki, Tag, Organization, Event).
 * Owner-only mode shows Add/Remove actions; Suggest is always available
 * if the caller wires `onPickSuggested`.
 *
 * Note: existing inspectors (Item.inspector, Collection.inspector) keep
 * their own inline viewer for now to avoid touching working flows during
 * Phase 6/7 closing. New surfaces should adopt this component directly.
 */
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { ActionPillButton } from './ActionPillButton';
import { usePanelFrame } from './panel-layout';

export type MediaGalleryItemKind = 'template' | 'inventory' | 'suggested';

export interface MediaGalleryItem {
  url: string;
  kind?: MediaGalleryItemKind;
  caption?: string | null;
  altText?: string | null;
}

export type MediaSource = 'library' | 'camera';

export interface MediaGalleryModalProps {
  visible: boolean;
  onClose: () => void;
  images: ReadonlyArray<MediaGalleryItem>;
  /** Owner-only: pick + upload a new inventory image. */
  onPickInventory?: (source: MediaSource) => Promise<void> | void;
  /** Anyone: suggest a new template image (governance suggestion). */
  onPickSuggested?: (source: MediaSource) => Promise<void> | void;
  /** Owner-only: remove an inventory image by URL. */
  onRemove?: (url: string) => Promise<void> | void;
  uploadingInventory?: boolean;
  uploadingSuggested?: boolean;
  ownerMode?: boolean;
  errorText?: string | null;
}

export const MediaGalleryModal: React.FC<MediaGalleryModalProps> = ({
  visible,
  onClose,
  images,
  onPickInventory,
  onPickSuggested,
  onRemove,
  uploadingInventory,
  uploadingSuggested,
  ownerMode,
  errorText,
}) => {
  const palette = useThemePalette();
  const { t } = useI18n();
  const frame = usePanelFrame('inspector');
  const cardWidth = frame.width;
  const slideHeight = Math.max(220, Math.min(frame.maxHeight * 0.58, 480));
  const [index, setIndex] = useState(0);
  const [menuOpen, setMenuOpen] = useState<null | 'suggest' | 'inventory'>(null);
  const scrollRef = useRef<ScrollView | null>(null);

  useEffect(() => {
    if (!visible) {
      setIndex(0);
      setMenuOpen(null);
    }
  }, [visible]);

  useEffect(() => {
    if (index >= images.length && images.length > 0) setIndex(images.length - 1);
  }, [images.length, index]);

  const active = images[index] ?? null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.card,
            {
              width: cardWidth,
              maxHeight: frame.maxHeight,
              borderRadius: frame.radius,
              backgroundColor: palette.collectorSurfaceSoft,
              borderColor: withAlpha(palette.collectorBorderSoft, 0.5),
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.collectorTextHeading }]}>
              {t('inspectorActions.galleryTitle')}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={18} color={palette.collectorTextMeta} />
            </TouchableOpacity>
          </View>

          {/* Carousel */}
          {images.length === 0 ? (
            <View style={[styles.emptySlide, { height: slideHeight, backgroundColor: withAlpha(palette.obsidianBlack, 0.4) }]}>
              <Text style={[styles.empty, { color: palette.collectorTextMeta }]}>
                {t('inspectorActions.galleryEmpty')}
              </Text>
            </View>
          ) : (
            <>
              <ScrollView
                ref={scrollRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => {
                  const idx = Math.round(e.nativeEvent.contentOffset.x / cardWidth);
                  setIndex(Math.max(0, Math.min(idx, images.length - 1)));
                }}
              >
                {images.map((img, idx) => (
                  <View key={`${img.url}-${idx}`} style={{ width: cardWidth, height: slideHeight }}>
                    <Image
                      source={{ uri: img.url }}
                      style={StyleSheet.absoluteFill}
                      contentFit="contain"
                    />
                    {img.kind ? (
                      <View
                        style={[
                          styles.kindBadge,
                          { backgroundColor: withAlpha(palette.obsidianBlack, 0.6) },
                        ]}
                      >
                        <Text style={[styles.kindBadgeText, { color: palette.ivoryWhite }]}>
                          {img.kind === 'template'
                            ? t('inspectorActions.galleryKindTemplate')
                            : t('inspectorActions.galleryKindInventory')}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ))}
              </ScrollView>
              {images.length > 1 ? (
                <View style={styles.dots}>
                  {images.map((_, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.dot,
                        {
                          backgroundColor:
                            idx === index
                              ? palette.pastelGold
                              : withAlpha(palette.collectorBorderSoft, 0.5),
                        },
                      ]}
                    />
                  ))}
                </View>
              ) : null}
            </>
          )}

          {errorText ? (
            <Text style={[styles.error, { color: palette.destructive }]} numberOfLines={2}>
              {errorText}
            </Text>
          ) : null}

          {/* Action bar */}
          <View style={styles.actions}>
            {onPickSuggested ? (
              <ActionPillButton
                label={t('inspectorActions.gallerySuggest')}
                icon="bulb-outline"
                busy={!!uploadingSuggested}
                variant="gold-filled"
                size="sm"
                style={styles.actionBtnCell}
                onPress={() => setMenuOpen(menuOpen === 'suggest' ? null : 'suggest')}
              />
            ) : null}
            {ownerMode && onPickInventory ? (
              <ActionPillButton
                label={t('inspectorActions.galleryAdd')}
                icon="add"
                busy={!!uploadingInventory}
                variant="accent-filled"
                size="sm"
                style={styles.actionBtnCell}
                onPress={() => setMenuOpen(menuOpen === 'inventory' ? null : 'inventory')}
              />
            ) : null}
            {ownerMode && onRemove && active && active.kind !== 'template' ? (
              <ActionPillButton
                label={t('inspectorActions.galleryRemove')}
                icon="trash-outline"
                variant="danger-filled"
                size="sm"
                style={styles.actionBtnCell}
                onPress={() => active && void onRemove(active.url)}
              />
            ) : null}
          </View>

          {/* Source picker sub-menu */}
          {menuOpen ? (
            <View style={[styles.subMenu, { borderTopColor: withAlpha(palette.collectorBorderSoft, 0.4) }]}>
              {(['library', 'camera'] as const).map((src) => (
                <TouchableOpacity
                  key={src}
                  style={styles.subMenuRow}
                  onPress={() => {
                    const target = menuOpen;
                    setMenuOpen(null);
                    if (target === 'suggest') void onPickSuggested?.(src);
                    else if (target === 'inventory') void onPickInventory?.(src);
                  }}
                >
                  <Ionicons
                    name={src === 'library' ? 'images-outline' : 'camera-outline'}
                    size={15}
                    color={palette.ivoryWhite}
                  />
                  <Text style={[styles.subMenuText, { color: palette.ivoryWhite }]}>
                    {src === 'library'
                      ? t('inspectorActions.gallerySourceLibrary')
                      : t('inspectorActions.gallerySourceCamera')}
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={styles.subMenuRow} onPress={() => setMenuOpen(null)}>
                <Text style={[styles.subMenuText, { color: palette.collectorTextMeta }]}>
                  {t('inspectorActions.cancel')}
                </Text>
              </TouchableOpacity>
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
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 16,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 14,
    letterSpacing: 0.4,
  },
  emptySlide: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    fontFamily: Fonts.sans,
    fontSize: 13,
  },
  kindBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  kindBadgeText: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 10,
    letterSpacing: 0.3,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  dot: { width: 6, height: 6, borderRadius: 999 },
  error: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
  },
  actionBtnCell: { flex: 1, borderRadius: 999 },
  subMenu: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  subMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  subMenuText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
  },
});
