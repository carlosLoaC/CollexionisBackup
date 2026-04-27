// lib/index.ts - Barrel export para facilitar imports

// API Clients (compartidos entre web, mobile, services)
export * from './api';

// Contratos (TypeScript interfaces/types + Zod schemas)
export * from './contracts';

// Frontend Display Models (camelCase, computed fields — use in UI components)
export * from './models';

// DTOs: import via subpath '@collexionis/lib/dtos' or '@collexionis/lib/dtos/auth.dto'
// NOT exported here to avoid NestJS dependencies in frontend bundles

// Enums
export * from './enums/actor.enums';
export * from './enums/email-provider.enum';
export * from './enums/email-type.enum';
export * from './enums/rarity.enum';
export * from './enums/role.enum';

// Utils (utilidades compartidas)
export * from './utils';

// Swagger: import via '@collexionis/lib/swagger' subpath if needed in backend
// NOT exported here to keep frontend bundles clean

// Prisma shared schema (no export in main barrel to keep frontend bundles clean)
// Import explicitly via subpath: '@collexionis/lib/prisma'

// Design System (colors, typography, spacing, etc.)
export * from './design';
// NestJS Backend Utilities (for microservices only)
// Import via '@collexionis/lib/nestjs' subpath to avoid frontend bundle bloat
// export * from './nestjs'; // NOT here - use subpath import instead
