import { AppViewMode, VIEW_MODE_DENSITY_ORDER } from '@/constants/view-modes';
import { useCallback, useMemo, useRef } from 'react';
import { State } from 'react-native-gesture-handler';

// THRESHOLDS: Increased moderately to filter scroll noise while preserving deliberate pinches.
// Scroll noise is typically 1.05-1.08. Deliberate pinch is 1.15+ or 0.85-.
// We add a persistence requirement to distinguish deliberate from accidental.
const PINCH_OUT_THRESHOLD = 1.20; // Was 1.12 (caught scroll jitter); 1.20 is clear deliberate threshold
const PINCH_IN_THRESHOLD = 0.80;  // Was 0.88 (caught scroll jitter); 0.80 is clear deliberate threshold

// ROBUSTNESS: Require sustained scale change, not just a peak.
// If scale goes 1.0 -> 1.05 -> 1.0, it's scroll noise, not a deliberate pinch.
// 100ms is tight enough to reject jitter but loose enough to allow smooth pinch gestures.
const MIN_SCALE_PERSISTENCE_MS = 100; // Hold the far-threshold scale for this duration

// RATE LIMITING: Prevent rapid successive mode changes.
const SWITCH_COOLDOWN_MS = 400; // Increased from 260ms

type GestureEvent = {
  nativeEvent?: {
    state?: number;
    scale?: number;
    numberOfPointers?: number;
  };
};

type UsePinchViewModeParams = {
  currentMode: AppViewMode;
  setMode: (mode: AppViewMode) => void;
  allowedModes: AppViewMode[];
  enabled?: boolean;
  isScrollBlockedRef?: { current: boolean }; // Live ref from list scroll lifecycle
};

function getOrderedModes(allowedModes: AppViewMode[]): AppViewMode[] {
  return VIEW_MODE_DENSITY_ORDER.filter((mode) => allowedModes.includes(mode));
}

function getNextModeForScale(
  currentMode: AppViewMode,
  orderedModes: AppViewMode[],
  scale: number,
): AppViewMode | null {
  const currentIndex = orderedModes.indexOf(currentMode);
  if (currentIndex < 0) return null;

  // Pinch out means "closer": move to less dense mode (bigger cards).
  if (scale > PINCH_OUT_THRESHOLD) {
    const nextIndex = Math.min(currentIndex + 1, orderedModes.length - 1);
    return orderedModes[nextIndex] === currentMode ? null : orderedModes[nextIndex];
  }

  // Pinch in means "farther": move to denser mode.
  if (scale < PINCH_IN_THRESHOLD) {
    const nextIndex = Math.max(currentIndex - 1, 0);
    return orderedModes[nextIndex] === currentMode ? null : orderedModes[nextIndex];
  }

  return null;
}

export function usePinchViewMode({
  currentMode,
  setMode,
  allowedModes,
  enabled = true,
  isScrollBlockedRef,
}: UsePinchViewModeParams) {
  const lastSwitchAt = useRef(0);
  const orderedModes = useMemo(() => getOrderedModes(allowedModes), [allowedModes]);

  // Track the extreme scale reached during the current gesture to detect persistence.
  const extremeScaleRef = useRef<number | null>(null);
  const extremeScaleTimestampRef = useRef(0);
  const maxPointersSeenRef = useRef(0);

  const onPinchStateChange = useCallback((event: GestureEvent) => {
    if (!enabled) return;
    if (orderedModes.length <= 1) return;

    const state = event.nativeEvent?.state;
    const scale = event.nativeEvent?.scale ?? 1;
    const numberOfPointers = event.nativeEvent?.numberOfPointers ?? 0;

    // Keep a live record of pointers across the gesture lifecycle.
    // On State.END many devices report 0 pointers, so we cannot validate using END only.
    if (numberOfPointers > maxPointersSeenRef.current) {
      maxPointersSeenRef.current = numberOfPointers;
    }

    // GUARD 1: Reject if scroll is active. Two-finger scroll can be misdetected as pinch.
    // Read from ref at event time (not from a stale render-time boolean snapshot).
    if (isScrollBlockedRef?.current) {
      extremeScaleRef.current = null;
      return;
    }

    // GUARD 2: Only process END state (gesture completion).
    if (state !== State.END) {
      // TRACK: On BEGAN/UPDATE, record extreme scales for persistence check.
      if ((state === State.BEGAN || state === State.ACTIVE) && scale !== 1) {
        if (
          !extremeScaleRef.current ||
          (scale > PINCH_OUT_THRESHOLD && scale > (extremeScaleRef.current || 0)) ||
          (scale < PINCH_IN_THRESHOLD && scale < (extremeScaleRef.current || 2))
        ) {
          extremeScaleRef.current = scale;
          extremeScaleTimestampRef.current = Date.now();
        }
      }
      return;
    }

    // GUARD 3: Reject if gesture never had two pointers.
    // Use maxPointersSeenRef instead of END state pointers.
    if (maxPointersSeenRef.current < 2) {
      extremeScaleRef.current = null;
      maxPointersSeenRef.current = 0;
      return;
    }

    // GUARD 4: Require scale persistence. Scale must remain extreme for MIN_SCALE_PERSISTENCE_MS.
    // This filters out brief fluctuations (scroll jitter) from deliberate pinches.
    if (extremeScaleRef.current) {
      const now = Date.now();
      const durationAtExtreme = now - extremeScaleTimestampRef.current;
      if (durationAtExtreme < MIN_SCALE_PERSISTENCE_MS) {
        extremeScaleRef.current = null;
        maxPointersSeenRef.current = 0;
        return;
      }
    }

    // GUARD 5: Cooldown period between mode switches.
    const now = Date.now();
    if (now - lastSwitchAt.current < SWITCH_COOLDOWN_MS) {
      extremeScaleRef.current = null;
      maxPointersSeenRef.current = 0;
      return;
    }

    // FINAL CHECK: Compute next mode.
    const nextMode = getNextModeForScale(currentMode, orderedModes, scale);
    if (!nextMode) {
      extremeScaleRef.current = null;
      maxPointersSeenRef.current = 0;
      return;
    }

    // MODE SWITCH: Update ref timestamps and trigger callback.
    lastSwitchAt.current = now;
    extremeScaleRef.current = null;
    maxPointersSeenRef.current = 0;
    setMode(nextMode);
  }, [enabled, orderedModes, currentMode, setMode, isScrollBlockedRef]);

  return {
    onPinchStateChange,
  };
}
