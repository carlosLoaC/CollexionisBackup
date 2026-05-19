/**
 * InspectorImageMorphContent
 *
 * Embedded morph content for the inspector "image explorer" mode.
 *
 * This is NOT a Modal. It renders only the section that appears BELOW the
 * (already-expanded) inspector image when the user taps the cover:
 *
 *   ── inspector image (controlled by parent) ───────
 *   nickname / name      (rendered by parent, slid below image)
 *   ── this component ─────────────────────
 *   • thumbnail carousel
 *   • action buttons (suggest cover / add / delete / report)
 *
 * The active slide is owned by the parent inspector so the same <Image />
 * used in the header stays mounted and simply swaps its URL (no flicker,
 * no second mount, no duplicate state).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Fonts, withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { ConfirmDialog } from './ConfirmDialog';
import { ActionPillButton } from './ActionPillButton';
import { ReportReasonModal, type ContentReportReason } from './ReportReasonModal';

export type InspectorImagePickSource = 'library' | 'camera';

export type MorphSlide = { url: string; kind: 'template' | 'inventory' };

export interface InspectorImageMorphContentProps {
  slides: ReadonlyArray<MorphSlide>;
  activeIndex: number;
  onChangeIndex: (index: number) => void;
  canManageInventory?: boolean;
  onSuggestCover?: (url: string) => Promise<void> | void;
  onPickAndSuggestCover?: (source: InspectorImagePickSource) => Promise<void> | void;
  onAddImage?: (source: InspectorImagePickSource) => Promise<void> | void;
  onRemoveImage?: (url: string) => Promise<void> | void;
  onReportImage?: (url: string, reason: ContentReportReason) => Promise<void> | void;
  uploadingSuggested?: boolean;
  uploadingInventory?: boolean;
  reportingImage?: boolean;
  errorText?: string | null;
  /** Morph progress [0..1] from parent. Used to stagger entrance. */
  progress?: Animated.AnimatedInterpolation<number> | Animated.Value;
}

const THUMBNAIL_SIZE = 60;
const THUMBNAIL_BORDER_ACTIVE = 3;

export function InspectorImageMorphContent({
  slides,
  activeIndex,
  onChangeIndex,
  canManageInventory = true,
  onSuggestCover,
  onPickAndSuggestCover,
  onAddImage,
  onRemoveImage,
  onReportImage,
  uploadingSuggested = false,
  uploadingInventory = false,
  reportingImage = false,
  errorText,
  progress,
}: InspectorImageMorphContentProps) {
  const palette = useThemePalette();
  const { t } = useTranslation();
  const thumbScrollRef = useRef<ScrollView>(null);
  const [confirmDeleteUrl, setConfirmDeleteUrl] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  // Fallback progress (instant 1) when parent doesn't supply one.
  const fallbackProgress = useRef(new Animated.Value(1)).current;
  const stageProgress: Animated.AnimatedInterpolation<number> | Animated.Value = progress ?? fallbackProgress;

  // Staggered entrance interpolations.
  // Carousel reveals first (0.45 → 0.75), buttons follow (0.65 → 1).
  const carouselOpacity = (stageProgress as Animated.Value).interpolate({
    inputRange: [0, 0.45, 0.75, 1],
    outputRange: [0, 0, 1, 1],
  });
  const carouselTranslateY = (stageProgress as Animated.Value).interpolate({
    inputRange: [0, 0.45, 0.75, 1],
    outputRange: [18, 18, 0, 0],
  });
  const buttonsOpacity = (stageProgress as Animated.Value).interpolate({
    inputRange: [0, 0.65, 1],
    outputRange: [0, 0, 1],
  });
  const buttonsTranslateY = (stageProgress as Animated.Value).interpolate({
    inputRange: [0, 0.65, 1],
    outputRange: [22, 22, 0],
  });

  const safeIndex = useMemo(
    () => Math.max(0, Math.min(activeIndex, Math.max(0, slides.length - 1))),
    [activeIndex, slides.length],
  );
  const active = slides[safeIndex] ?? null;
  const isTemplateSlide = active?.kind === 'template';

  useEffect(() => {
    if (!thumbScrollRef.current || slides.length <= 1) return;
    const offset = safeIndex * (THUMBNAIL_SIZE + 8);
    thumbScrollRef.current.scrollTo({ x: offset, animated: true });
  }, [safeIndex, slides.length]);

  const suggestDisabled =
    uploadingSuggested ||
    (!onSuggestCover && !onPickAndSuggestCover) ||
    (isTemplateSlide && !onPickAndSuggestCover) ||
    (!isTemplateSlide && !onSuggestCover);

  const addDisabled = !onAddImage || !canManageInventory || uploadingInventory;
  const removeDisabled =
    !onRemoveImage || isTemplateSlide || !active || !canManageInventory;
  const reportDisabled = !onReportImage || !active || reportingImage;

  const handleSuggestCover = useCallback(() => {
    if (active && !isTemplateSlide && onSuggestCover) {
      void onSuggestCover(active.url);
      return;
    }
    if (!onPickAndSuggestCover) return;
    void onPickAndSuggestCover('library');
  }, [active, isTemplateSlide, onSuggestCover, onPickAndSuggestCover]);

  const handleAdd = useCallback(() => {
    if (!onAddImage || !canManageInventory) return;
    void onAddImage('library');
  }, [onAddImage, canManageInventory]);

  const handleRemoveClick = useCallback(() => {
    if (active && !isTemplateSlide && !removeDisabled) {
      setConfirmDeleteUrl(active.url);
    }
  }, [active, isTemplateSlide, removeDisabled]);

  const handleConfirmDelete = useCallback(async () => {
    if (confirmDeleteUrl && onRemoveImage) {
      const url = confirmDeleteUrl;
      setConfirmDeleteUrl(null);
      try {
        await onRemoveImage(url);
      } catch {
        // parent surfaces error
      }
    }
  }, [confirmDeleteUrl, onRemoveImage]);

  const handleReportImage = useCallback(
    (reason: ContentReportReason) => {
      if (!onReportImage || !active) return;
      void onReportImage(active.url, reason);
    },
    [onReportImage, active],
  );

  return (
    <View style={styles.root}>
      {/* Thumbnail carousel */}
      {slides.length > 0 ? (
        <Animated.View style={[styles.thumbCarouselContainer, { opacity: carouselOpacity, transform: [{ translateY: carouselTranslateY }] }]}>
          <ScrollView
            ref={thumbScrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbCarouselContent}
            scrollEventThrottle={16}
          >
            {slides.map((slide, i) => {
              const isActive = i === safeIndex;
              return (
                <Pressable
                  key={`${slide.kind}-${i}-${slide.url}`}
                  onPress={() => onChangeIndex(i)}
                  style={[
                    styles.thumbnail,
                    {
                      borderWidth: isActive ? THUMBNAIL_BORDER_ACTIVE : 1,
                      borderColor: isActive
                        ? palette.pastelGold
                        : withAlpha(palette.collectorBorderSoft, 0.5),
                      width: THUMBNAIL_SIZE + (isActive ? THUMBNAIL_BORDER_ACTIVE * 2 : 2),
                      height: THUMBNAIL_SIZE + (isActive ? THUMBNAIL_BORDER_ACTIVE * 2 : 2),
                    },
                  ]}
                >
                  <Image
                    source={{ uri: slide.url }}
                    style={{ width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE, borderRadius: 6 }}
                    resizeMode="cover"
                  />
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      ) : (
        <View style={styles.emptyState}>
          <Ionicons name="albums-outline" size={28} color={withAlpha(palette.ivoryWhite, 0.5)} />
          <Text style={[styles.emptyText, { color: palette.textSecondary, fontFamily: Fonts.sans }]}>
            {t('inspectorImage.empty')}
          </Text>
        </View>
      )}

      {errorText ? (
        <Text style={[styles.errorText, { color: palette.destructive }]} numberOfLines={2}>
          {errorText}
        </Text>
      ) : null}

      {/* Action buttons */}
      <Animated.View style={[styles.actionsCol, { opacity: buttonsOpacity, transform: [{ translateY: buttonsTranslateY }] }]}>
        <ActionPillButton
          icon="bulb-outline"
          label={t('inspectorImage.suggestCover')}
          variant="wiki-outline"
          onPress={handleSuggestCover}
          disabled={suggestDisabled}
        />
        <ActionPillButton
          icon="add"
          label={t('inspectorImage.addImage')}
          variant="accent-filled"
          onPress={handleAdd}
          disabled={addDisabled}
        />
        <ActionPillButton
          icon="trash-outline"
          label={t('inspectorImage.removeImage')}
          variant="danger-filled"
          onPress={handleRemoveClick}
          disabled={removeDisabled}
        />
        <ActionPillButton
          icon="flag-outline"
          label={t('inspectorActions.report')}
          variant="report-filled"
          onPress={() => setReportOpen(true)}
          disabled={reportDisabled}
          busy={reportingImage}
        />
      </Animated.View>

      <ConfirmDialog
        visible={confirmDeleteUrl !== null}
        onClose={() => setConfirmDeleteUrl(null)}
        onConfirm={handleConfirmDelete}
        title={t('inspectorImage.removeConfirmTitle')}
        body={t('inspectorImage.removeConfirmBody')}
        confirmLabel={t('inspectorImage.delete')}
        variant="danger"
      />
      <ReportReasonModal
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        onPick={handleReportImage}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%' },
  thumbCarouselContainer: {
    width: '100%',
    height: 78,
    marginTop: 6,
    paddingHorizontal: 14,
  },
  thumbCarouselContent: {
    gap: 8,
    alignItems: 'center',
  },
  thumbnail: {
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    width: '100%',
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyText: { fontSize: 12 },
  errorText: {
    marginTop: 8,
    marginBottom: 4,
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 14,
  },
  actionsCol: {
    width: '100%',
    flexDirection: 'column',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 14,
  },
});

export default InspectorImageMorphContent;
