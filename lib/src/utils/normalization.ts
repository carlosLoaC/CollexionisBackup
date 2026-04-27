/**
 * Normalization utilities for WIKI module
 * Handles slug generation, string normalization, etc.
 */

/**
 * Normalizes a string to a URL-friendly slug
 */
export function normalize(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '') // Remove special characters
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
    .replace(/^-+|-+$/g, ''); // Remove leading/trailing hyphens
}

/**
 * Generates a unique slug by appending a counter if needed
 */
export function generateUniqueSlug(
  baseSlug: string,
  existingSlugs: string[],
): string {
  let slug = baseSlug;
  let counter = 1;

  while (existingSlugs.includes(slug)) {
    slug = `${baseSlug}-${counter}`;
    counter++;
  }

  return slug;
}

/**
 * Removes accents and diacritical marks from strings
 */
export function removeAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Sanitizes input strings for database storage
 */
export function sanitize(input: string): string {
  return input
    .trim()
    .replace(/\0/g, '') // Remove null bytes
    .substring(0, 5000); // Limit length
}

/**
 * Validates and normalizes a name field
 */
export function validateAndNormalizeName(
  name: string,
  minLength = 1,
  maxLength = 300,
): string {
  const normalized = sanitize(name);

  if (normalized.length < minLength || normalized.length > maxLength) {
    throw new Error(
      `Name must be between ${minLength} and ${maxLength} characters`,
    );
  }

  return normalized;
}

/**
 * Extracts and validates a year field
 */
export function validateYear(year?: number): number | undefined {
  if (year === undefined || year === null) {
    return undefined;
  }

  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    throw new Error('Year must be a valid integer between 1900 and 2100');
  }

  return year;
}

/**
 * Validates currency codes
 */
export function validateCurrency(currency: string): string {
  const validCurrencies = [
    'USD',
    'EUR',
    'GBP',
    'JPY',
    'CAD',
    'AUD',
    'CHF',
    'CNY',
    'INR',
    'BRL',
    'MXN',
  ];

  if (!validCurrencies.includes(currency.toUpperCase())) {
    throw new Error(
      `Invalid currency code. Supported: ${validCurrencies.join(', ')}`,
    );
  }

  return currency.toUpperCase();
}
