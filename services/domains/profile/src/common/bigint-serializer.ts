/**
 * Helper para serializar BigInt a string para JSON responses
 * Prisma retorna BigInt para IDs, pero Express no puede serializar BigInt a JSON
 * Este helper convierte recursivamente BigInt a string
 */

export function serializeBigInt<T>(obj: T): T {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj === 'bigint') {
    return obj.toString() as T;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => serializeBigInt(item)) as T;
  }

  if (typeof obj === 'object') {
    const serialized: Record<string, unknown> = {};
    for (const key in obj as Record<string, unknown>) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        serialized[key] = serializeBigInt((obj as Record<string, unknown>)[key]);
      }
    }
    return serialized as T;
  }

  return obj;
}

