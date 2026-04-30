/**
 * Re-export del cliente Prisma generado.
 *
 * El generator `prisma-client` (Prisma 7+) emite TS plano en `./generated/prisma`.
 * Este archivo es la fachada estable que consumen TODOS los servicios y scripts:
 *   import { PrismaClient, Prisma, Rol, ... } from '@collexionis/lib/prisma-client'
 *
 * No importar desde '@prisma/client' directamente (el paquete es runtime-only en v7).
 */
export * from './generated/prisma/client';
