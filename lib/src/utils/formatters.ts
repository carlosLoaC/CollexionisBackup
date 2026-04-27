/**
 * Utilidades de formateo compartidas
 */

/**
 * Formatear fecha a string legible
 */
export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Formatear moneda
 */
export function formatCurrency(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency,
  }).format(amount);
}

/**
 * Formatear número de item (padding con ceros)
 */
export function formatItemNumber(value?: string | number | null): string {
  if (value === undefined || value === null) return '';
  const num = typeof value === 'number' ? value : parseInt(String(value), 10);
  if (Number.isNaN(num)) return String(value);
  return num.toString().padStart(3, '0');
}

/**
 * Delay/espera en milisegundos
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Truncar texto con ellipsis
 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + '...';
}

/**
 * Capitalizar primera letra
 */
export function capitalize(text: string): string {
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}
