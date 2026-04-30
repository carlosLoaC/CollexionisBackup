'use client';

import { CollexionisMark } from '@/components/ui/CollexionisMark';

type Size = 'sm' | 'md' | 'lg';

const SIZE_PX: Record<Size, number> = {
  sm: 96,
  md: 160,
  lg: 224,
};

/**
 * BrandedLoader — solo el logo Collexionis con un destello que recorre
 * la silueta en sentido de las manecillas del reloj de forma continua.
 *
 * - Sin badge ni recuadro: el logo es protagonista absoluto.
 * - El destello se enmascara con la silueta del logo (mask-image) para
 *   que parezca que el reflejo barre la pieza metálica.
 */
export function BrandedLoader({ size = 'md' }: { size?: Size }) {
  const px = SIZE_PX[size];

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: px, height: px }}
      role="status"
      aria-label="Cargando"
    >
      <CollexionisMark size={px} shadow="on" />
      <span
        aria-hidden
        className="cx-loader-shine pointer-events-none absolute inset-0"
        style={{
          WebkitMaskImage: 'url(/brand/logo-cx.png)',
          maskImage: 'url(/brand/logo-cx.png)',
          WebkitMaskSize: 'contain',
          maskSize: 'contain',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
          WebkitMaskPosition: 'center',
          maskPosition: 'center',
        }}
      />
      <style>{`
        @keyframes cx-loader-rotate {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        .cx-loader-shine {
          background: conic-gradient(
            from 0deg,
            rgba(255, 255, 255, 0) 0deg,
            rgba(255, 255, 255, 0.95) 35deg,
            rgba(255, 255, 255, 0.35) 70deg,
            rgba(255, 255, 255, 0) 110deg,
            rgba(255, 255, 255, 0) 360deg
          );
          mix-blend-mode: screen;
          animation: cx-loader-rotate 1.8s linear infinite;
          will-change: transform;
          transform-origin: center;
        }
        @media (prefers-reduced-motion: reduce) {
          .cx-loader-shine {
            animation-duration: 4s;
          }
        }
      `}</style>
    </div>
  );
}
