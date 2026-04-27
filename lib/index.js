"use strict";
// lib/index.ts - Barrel export para facilitar imports
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
// API Clients (compartidos entre web, mobile, services)
__exportStar(require("./src/api"), exports);
// Contratos (TypeScript interfaces/types)
__exportStar(require("./src/contracts/email.contract"), exports);
// DTOs (Data Transfer Objects)
// Auth DTOs with NestJS decorators para backend
__exportStar(require("./src/dtos"), exports);
// Enums
__exportStar(require("./src/enums/actor.enums"), exports);
__exportStar(require("./src/enums/email-provider.enum"), exports);
__exportStar(require("./src/enums/email-type.enum"), exports);
__exportStar(require("./src/enums/rarity.enum"), exports);
// Utils (utilidades compartidas)
__exportStar(require("./src/utils"), exports);
// Browser-only helpers (guarded)
__exportStar(require("./src/browser/session"), exports);
// Swagger (backend-only, safe for NestJS services)
__exportStar(require("./src/swagger"), exports);
// Prisma shared schema
__exportStar(require("./src/prisma"), exports);
//# sourceMappingURL=index.js.map