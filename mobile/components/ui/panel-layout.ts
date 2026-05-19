import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

type PanelKind = 'inspector' | 'confirm';

export type PanelFrame = {
  overlayPaddingHorizontal: number;
  width: number;
  maxHeight: number;
  radius: number;
};

export function usePanelFrame(kind: PanelKind): PanelFrame {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  return useMemo(() => {
    const overlayPaddingHorizontal = kind === 'confirm' ? 16 : 0;
    const widthCap = kind === 'confirm' ? 420 : screenWidth;
    const heightRatio = kind === 'confirm' ? 0.62 : 0.86;
    const heightCap = kind === 'confirm' ? 380 : screenHeight;
    const radius = kind === 'confirm' ? 18 : 24;
    const widthRatio = kind === 'confirm' ? undefined : 0.94;

    return {
      overlayPaddingHorizontal,
      width: Math.round(
        widthRatio
          ? screenWidth * widthRatio
          : Math.min(screenWidth - overlayPaddingHorizontal * 2, widthCap),
      ),
      maxHeight: Math.round(Math.min(screenHeight * heightRatio, heightCap)),
      radius,
    };
  }, [kind, screenHeight, screenWidth]);
}
