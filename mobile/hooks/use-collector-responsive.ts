import { getStandardCardColumns } from '@/components/features/feature-layout';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

export type CollectorDensity = 'xs' | 'sm' | 'md' | 'lg';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getCollectorDensity(width: number): CollectorDensity {
  if (width < 360) return 'xs';
  if (width < 420) return 'sm';
  if (width < 860) return 'md';
  return 'lg';
}

export function useCollectorResponsive() {
  const { width, height } = useWindowDimensions();

  return useMemo(() => {
    const density = getCollectorDensity(width);
    const scale = clamp(width / 390, 0.88, 1.36);
    const gutter = Math.round((density === 'xs' ? 10 : density === 'sm' ? 12 : density === 'md' ? 16 : 20) * scale);
    const rowGap = Math.max(8, Math.round(12 * scale));
    const sectionGap = Math.max(10, Math.round(14 * scale));
    const radius = Math.round(12 * scale);
    const cardColumns = getStandardCardColumns(width);
    const checklistColumns = Math.max(4, Math.min(9, Math.floor((width - gutter * 2) / 54)));
    const gap = rowGap;
    const columns = cardColumns;

    return {
      width,
      height,
      density,
      scale,
      gutter,
      rowGap,
      gap,
      sectionGap,
      radius,
      cardColumns,
      columns,
      checklistColumns,
      isXs: density === 'xs',
      isSm: density === 'sm',
      isMd: density === 'md',
      isLg: density === 'lg',
    };
  }, [height, width]);
}
