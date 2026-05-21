import { withAlpha } from '@/constants/globals';
import { formatItemNumber } from '@/utils/format-item-number';
import { useThemePalette } from '@/hooks/use-theme-palette';
import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, GestureResponderEvent, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const ITEM_CHECK_GRAY = {
  bg: '#6E6E6E',
  border: '#565656',
  number: '#F2F2F2',
  counterBg: '#888888',
  counterBorder: '#626262',
  counterText: '#EFEFEF',
};

export interface ItemChecklistProps {
  id: string;
  name?: string;
  number?: string | number;
  copiesCount?: number;
  isNew?: boolean;
  disabled?: boolean;
  isTransitioning?: boolean;
  onAdd?: (id: string) => void;
  onLongPress?: (origin: { x: number; y: number }) => void;
}

const CHECKLIST_LONG_PRESS_DELAY = 180;

function ItemChecklistImpl({
  id,
  number = '000',
  copiesCount = 0,
  isNew = false,
  disabled = false,
  isTransitioning = false,
  onAdd,
  onLongPress,
}: ItemChecklistProps) {
  const palette = useThemePalette();
  const hasCopies = copiesCount > 0;
  // Badge semantics: the first copy IS the checkmark ("the one I own"). The
  // badge shows ONLY the number of EXTRA copies beyond the first, so:
  //   1 copy  → no badge (just ✓)
  //   2 copies → badge "1" (one extra)
  //   3 copies → badge "2"
  const extraCopies = Math.max(0, copiesCount - 1);
  const showBadge = extraCopies > 0;
  const badgeLabel = extraCopies > 9 ? '9+' : String(extraCopies);
  const formattedNumber = formatItemNumber(number) || '000';
  const isFresh = hasCopies && isNew;
  const slotSize = 18;

  // Animación de escala al marcar como obtenido
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const freshPulseAnim = useRef(new Animated.Value(0)).current;
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const cancelPendingLongPress = useCallback(() => {
    pressStartRef.current = null;
    clearLongPressTimer();
  }, [clearLongPressTimer]);

  useEffect(() => {
    if (isTransitioning && hasCopies) {
      // Hacer pulse: 1 -> 1.15 -> 1
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.15,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isTransitioning, hasCopies, scaleAnim]);

  useEffect(() => {
    if (!isFresh) {
      freshPulseAnim.stopAnimation();
      freshPulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(freshPulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(freshPulseAnim, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [freshPulseAnim, isFresh]);

  useEffect(() => cancelPendingLongPress, [cancelPendingLongPress]);

  const handlePressIn = useCallback((event: GestureResponderEvent) => {
    if (!onLongPress || disabled) return;

    const { pageX, pageY } = event.nativeEvent;
    pressStartRef.current = { x: pageX, y: pageY };
    clearLongPressTimer();
    longPressTimerRef.current = setTimeout(() => {
      const origin = pressStartRef.current;
      if (!origin) return;
      pressStartRef.current = null;
      longPressTimerRef.current = null;
      onLongPress(origin);
    }, CHECKLIST_LONG_PRESS_DELAY);
  }, [clearLongPressTimer, disabled, onLongPress]);

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      disabled={disabled}
      style={[styles.wrapper, !hasCopies && styles.inactive, disabled && styles.disabled]}
      onPress={() => onAdd?.(id)}
      onPressIn={handlePressIn}
      onPressOut={cancelPendingLongPress}
    >
      <Animated.View
        style={[
          styles.circle,
          {
            borderColor: hasCopies ? withAlpha(palette.uiListBorder, 0.9) : ITEM_CHECK_GRAY.border,
            backgroundColor: hasCopies
              ? withAlpha(palette.uiListBg, 0.9)
              : ITEM_CHECK_GRAY.bg,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        {isFresh ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.freshAura,
              {
                borderColor: palette.collectorAccent,
                shadowColor: palette.collectorAccent,
                opacity: freshPulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
              },
            ]}
          />
        ) : null}

        <Text
          style={[
            styles.number,
            {
              color: hasCopies ? palette.ivoryWhite : ITEM_CHECK_GRAY.number,
              fontWeight: hasCopies ? '800' : '500',
            },
          ]}
        >
          {formattedNumber}
        </Text>

        {showBadge ? (
          <View
            style={[
              styles.counter,
              {
                borderColor: hasCopies ? palette.uiBadgeBorder : ITEM_CHECK_GRAY.counterBorder,
                backgroundColor: hasCopies ? withAlpha(palette.uiBadgeBg, 0.92) : ITEM_CHECK_GRAY.counterBg,
                width: slotSize,
                height: slotSize,
                borderRadius: slotSize / 2,
              },
            ]}
          >
            <Text style={[styles.counterText, { color: hasCopies ? palette.uiBadgeAccentText : ITEM_CHECK_GRAY.counterText }]}>{badgeLabel}</Text>
          </View>
        ) : null}
      </Animated.View>
    </TouchableOpacity>
  );
}

// Memoize on the visual props only. Callback identity is intentionally ignored:
// the parent recreates onAdd/onLongPress every render, but their behavior is
// stable per id, so rows must NOT re-render when only callback identity changes.
// Without this guard, every tap re-renders the entire grid (visible "pulse").
export const ItemChecklist = React.memo(ItemChecklistImpl, (prev, next) => (
  prev.id === next.id &&
  prev.number === next.number &&
  prev.copiesCount === next.copiesCount &&
  prev.isNew === next.isNew &&
  prev.disabled === next.disabled &&
  prev.isTransitioning === next.isTransitioning
));

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactive: {
    opacity: 0.5,
  },
  disabled: {
    opacity: 0.5,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  freshAura: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 22,
    borderWidth: 1.2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.38,
    shadowRadius: 10,
    elevation: 6,
  },
  number: {
    maxWidth: 32,
    fontSize: 14,
    textAlign: 'center',
    letterSpacing: 0.1,
  },
  counter: {
    position: 'absolute',
    right: -6,
    top: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterText: {
    fontSize: 10,
    fontWeight: '800',
  },
});
