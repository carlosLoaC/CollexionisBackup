// lib/index.ts - Barrel export para facilitar imports

// API Clients (compartidos entre web, mobile, services)
export * from './src/api';

// Contratos (TypeScript interfaces/types)
export * from './src/contracts/email.contract';

// DTOs (Data Transfer Objects)
// Auth DTOs with NestJS decorators para backend
export * from './src/dtos';

// Enums
export * from './src/enums/actor.enums';
export * from './src/enums/email-provider.enum';
export * from './src/enums/email-type.enum';
export * from './src/enums/rarity.enum';

// Utils (utilidades compartidas)
export * from './src/utils';

// Browser-only helpers (guarded)
export * from './src/browser/session';

// Swagger (backend-only, safe for NestJS services)
export * from './src/swagger';

// Prisma shared schema
export * from './src/prisma';
