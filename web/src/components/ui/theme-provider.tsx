'use client';

import * as React from 'react';
import { ThemeProvider as NextThemesProvider } from 'next-themes';

// CORRECCIÓN ESTRATÉGICA: En lugar de importar el tipo desde una ruta interna,
// inferimos las props directamente del componente que nos provee la librería.
// Esto es más robusto y previene errores si la librería cambia su estructura interna.
type ThemeProviderProps = React.ComponentProps<typeof NextThemesProvider>;

/**
 * Componente proveedor para la gestión de temas en toda la aplicación.
 * Utiliza la librería 'next-themes' para manejar el estado del tema,
 * la persistencia en localStorage y la sincronización con la clase en el <html>.
 */
export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>;
}
