'use client';

import React from 'react';

interface VideoBackgroundProps {
  src: string;
  brightness?: number;
}

export function VideoBackground({ src, brightness = 0.5 }: VideoBackgroundProps) {
  const [error, setError] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    console.log('[VideoBackground] Attempting to load video:', src);
  }, [src]);

  const handleError = (e: React.SyntheticEvent<HTMLVideoElement, Event>) => {
    console.error('[VideoBackground] Error loading video:', src, e);
    setError(true);
  };

  const handleLoadedData = () => {
    console.log('[VideoBackground] Video loaded successfully:', src);
    setLoaded(true);
  };

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden z-0">
      {/* Capa de superposición para el brillo */}
      <div
        className="absolute inset-0 w-full h-full z-10"
        style={{ backgroundColor: `rgba(0, 0, 0, ${brightness})` }}
      />
      {/* Elemento de video */}
      {!error && (
        <video
          className="absolute top-1/2 left-1/2 min-w-full min-h-full w-auto h-auto -translate-x-1/2 -translate-y-1/2 object-cover pointer-events-none"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          aria-hidden
          onError={handleError}
          onLoadedData={handleLoadedData}
        >
          <source src={src} type="video/mp4" />
          Tu navegador no soporta el video.
        </video>
      )}
      {error && (
        <div className="absolute inset-0 bg-background/95 flex items-center justify-center text-muted-foreground text-sm">
          Video no disponible
        </div>
      )}
    </div>
  );
}
