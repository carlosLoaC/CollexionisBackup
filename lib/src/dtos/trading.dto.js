"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TradingResponseDto = exports.TradingStatsDto = exports.TradingChainCandidateDto = exports.TradingExchangeOptionDto = exports.TradingItemDto = void 0;
const swagger_1 = require("@nestjs/swagger");
// =====================================================
// TRADING DTOs
// =====================================================
class TradingItemDto {
}
exports.TradingItemDto = TradingItemDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'ID del registro de inventario (UserCollection o UserItem)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['collection', 'item', 'itemVersion'], description: 'Tipo de entidad' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "type", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'ID del usuario dueño del item' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "userId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        enum: ['ForSale', 'ForTrade', 'ForAuction', 'Trading'],
        description: 'Estado del item en trading',
    }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'ID de la entidad (CollectionId o ItemId)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "entityId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Nombre del item o colección' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Slug del item o colección' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'URL de la imagen' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "imageUrl", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Número del item (solo para items)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "itemNumber", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Nombre de la colección' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "collectionName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Año de la colección' }),
    __metadata("design:type", Number)
], TradingItemDto.prototype, "collectionYear", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Rareza' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "rarity", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Nombre del tipo (solo para collections)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "typeName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Condición del item' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "condition", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Tipo de consecución en inventario' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "acquisitionType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Precio pagado' }),
    __metadata("design:type", Number)
], TradingItemDto.prototype, "pricePaid", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Precio de venta asignado en inventario (listing)' }),
    __metadata("design:type", Number)
], TradingItemDto.prototype, "askingPrice", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Mínimo de mercado para esta entidad' }),
    __metadata("design:type", Number)
], TradingItemDto.prototype, "marketMinPrice", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Promedio de mercado para esta entidad' }),
    __metadata("design:type", Number)
], TradingItemDto.prototype, "marketAvgPrice", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Máximo de mercado para esta entidad' }),
    __metadata("design:type", Number)
], TradingItemDto.prototype, "marketMaxPrice", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Valor estimado actual' }),
    __metadata("design:type", Number)
], TradingItemDto.prototype, "currentEstimatedValue", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Moneda' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "currency", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Apodo personalizado' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "nickname", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Ubicación física' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "location", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Referencia de almacenamiento' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "storageReference", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Notas del inventario' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "notes", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Características especiales' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "specialCharacteristics", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Descripción bibliográfica' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Editorial/Fabricante' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "publisherName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Edición' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "edition", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Serie' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "series", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'URL oficial' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "officialUrl", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Fecha de lanzamiento' }),
    __metadata("design:type", Date)
], TradingItemDto.prototype, "releaseDate", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Edición limitada' }),
    __metadata("design:type", Boolean)
], TradingItemDto.prototype, "isLimitedEdition", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Tirada total' }),
    __metadata("design:type", Number)
], TradingItemDto.prototype, "totalPrintRun", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Subset/colección interna del ítem' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "subset", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Es chase' }),
    __metadata("design:type", Boolean)
], TradingItemDto.prototype, "isChase", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Es promo' }),
    __metadata("design:type", Boolean)
], TradingItemDto.prototype, "isPromo", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Es error card/item' }),
    __metadata("design:type", Boolean)
], TradingItemDto.prototype, "isError", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Nombre de versión (itemVersion)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "versionName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Código de versión (itemVersion)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "versionCode", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Variante de color (itemVersion)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "colorVariant", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Acabado (itemVersion)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "finish", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Rango de serial (itemVersion)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "serialNumberRange", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Detalles de autógrafo (itemVersion)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "autographDetails", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Servicio de gradación (itemVersion)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "gradingService", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Valor de gradación (itemVersion)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "gradeValue", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Fecha de actualización' }),
    __metadata("design:type", Date)
], TradingItemDto.prototype, "updatedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Fecha de creación' }),
    __metadata("design:type", Date)
], TradingItemDto.prototype, "createdAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'TRUE si el usuario necesita este item (no lo tiene con Status Active)',
    }),
    __metadata("design:type", Boolean)
], TradingItemDto.prototype, "needsItem", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'TRUE si mutual match: item ForTrade + usuario lo necesita + dueño necesita algo del usuario',
    }),
    __metadata("design:type", Boolean)
], TradingItemDto.prototype, "mutualMatch", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        required: false,
        description: 'TRUE si es un match perfecto (ambos tienen exactamente lo que el otro necesita)',
    }),
    __metadata("design:type", Boolean)
], TradingItemDto.prototype, "perfectMatch", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'ID del CollectionTag (si aplica)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "collectionTagId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Nombre del CollectionTag (si aplica)' }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "collectionTagName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        required: false,
        enum: ['none', 'needs', 'mutual', 'chain'],
        description: 'Nivel de matching para el UI',
    }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "matchLevel", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        required: false,
        enum: ['none', 'gold', 'orange'],
        description: 'Highlight visual recomendado para la tarjeta',
    }),
    __metadata("design:type", String)
], TradingItemDto.prototype, "highlight", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'TRUE si la tarjeta debe pulsar' }),
    __metadata("design:type", Boolean)
], TradingItemDto.prototype, "pulse", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, type: () => [TradingExchangeOptionDto] }),
    __metadata("design:type", Array)
], TradingItemDto.prototype, "exchangeOptions", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, type: () => [TradingChainCandidateDto] }),
    __metadata("design:type", Array)
], TradingItemDto.prototype, "chainCandidates", void 0);
class TradingExchangeOptionDto {
}
exports.TradingExchangeOptionDto = TradingExchangeOptionDto;
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['collection', 'item', 'itemVersion'] }),
    __metadata("design:type", String)
], TradingExchangeOptionDto.prototype, "type", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'ID del registro de inventario del usuario (UserCollection/UserItem/UserItemVersion)' }),
    __metadata("design:type", String)
], TradingExchangeOptionDto.prototype, "userItemId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'ID de la entidad base (CollectionId/ItemId/ItemVersionId)' }),
    __metadata("design:type", String)
], TradingExchangeOptionDto.prototype, "entityId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Nombre de la entidad' }),
    __metadata("design:type", String)
], TradingExchangeOptionDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'URL de imagen' }),
    __metadata("design:type", String)
], TradingExchangeOptionDto.prototype, "imageUrl", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Nombre de la colección' }),
    __metadata("design:type", String)
], TradingExchangeOptionDto.prototype, "collectionName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Número del item' }),
    __metadata("design:type", String)
], TradingExchangeOptionDto.prototype, "itemNumber", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, description: 'Rareza' }),
    __metadata("design:type", String)
], TradingExchangeOptionDto.prototype, "rarity", void 0);
class TradingChainCandidateDto {
}
exports.TradingChainCandidateDto = TradingChainCandidateDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'ID del listing intermediario en la cadena' }),
    __metadata("design:type", String)
], TradingChainCandidateDto.prototype, "viaListingId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'UserId del dueño intermediario' }),
    __metadata("design:type", String)
], TradingChainCandidateDto.prototype, "viaOwnerId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['collection', 'item', 'itemVersion'] }),
    __metadata("design:type", String)
], TradingChainCandidateDto.prototype, "viaType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'ID de la entidad intermediaria' }),
    __metadata("design:type", String)
], TradingChainCandidateDto.prototype, "viaEntityId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'UserItemId que el usuario ofrece al intermediario' }),
    __metadata("design:type", String)
], TradingChainCandidateDto.prototype, "offerUserItemId", void 0);
class TradingStatsDto {
}
exports.TradingStatsDto = TradingStatsDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Total de items en trading' }),
    __metadata("design:type", Number)
], TradingStatsDto.prototype, "totalItems", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Cantidad de items que el usuario necesita' }),
    __metadata("design:type", Number)
], TradingStatsDto.prototype, "needsItemCount", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Cantidad de mutual matches' }),
    __metadata("design:type", Number)
], TradingStatsDto.prototype, "mutualMatchCount", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Cantidad de perfect matches' }),
    __metadata("design:type", Number)
], TradingStatsDto.prototype, "perfectMatchCount", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Items en venta' }),
    __metadata("design:type", Number)
], TradingStatsDto.prototype, "forSaleCount", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Items para intercambio' }),
    __metadata("design:type", Number)
], TradingStatsDto.prototype, "forTradeCount", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Items en subasta' }),
    __metadata("design:type", Number)
], TradingStatsDto.prototype, "forAuctionCount", void 0);
class TradingResponseDto {
}
exports.TradingResponseDto = TradingResponseDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [TradingItemDto] }),
    __metadata("design:type", Array)
], TradingResponseDto.prototype, "items", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Total de items (para paginación)' }),
    __metadata("design:type", Number)
], TradingResponseDto.prototype, "total", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ required: false, type: TradingStatsDto }),
    __metadata("design:type", TradingStatsDto)
], TradingResponseDto.prototype, "stats", void 0);
