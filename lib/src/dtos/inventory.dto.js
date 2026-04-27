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
exports.UserItemVersionResponseDto = exports.UpdateUserItemVersionDto = exports.CreateUserItemVersionDto = exports.UserItemResponseDto = exports.UpdateUserItemDto = exports.CreateUserItemDto = exports.UserCollectionResponseDto = exports.UpdateUserCollectionDto = exports.CreateUserCollectionDto = exports.ItemCondition = exports.AcquisitionType = exports.OwnershipStatus = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
// Enums
var OwnershipStatus;
(function (OwnershipStatus) {
    OwnershipStatus['Pending'] = 'Pending';
    OwnershipStatus['New'] = 'New';
    OwnershipStatus["Active"] = "Active";
    OwnershipStatus["ForSale"] = "ForSale";
    OwnershipStatus["ForTrade"] = "ForTrade";
    OwnershipStatus["ForAuction"] = "ForAuction";
    OwnershipStatus['Trading'] = 'Trading';
    OwnershipStatus["Inactive"] = "Inactive";
})(OwnershipStatus || (exports.OwnershipStatus = OwnershipStatus = {}));
var AcquisitionType;
(function (AcquisitionType) {
    AcquisitionType["Purchase"] = "Purchase";
    AcquisitionType["Trade"] = "Trade";
    AcquisitionType["Gift"] = "Gift";
    AcquisitionType["Reward"] = "Reward";
    AcquisitionType["PackOpening"] = "PackOpening";
    AcquisitionType["Inheritance"] = "Inheritance";
    AcquisitionType["Promotion"] = "Promotion";
    AcquisitionType["ManualEntry"] = "ManualEntry";
})(AcquisitionType || (exports.AcquisitionType = AcquisitionType = {}));
var ItemCondition;
(function (ItemCondition) {
    ItemCondition["FactorySealed"] = "FactorySealed";
    ItemCondition["Mint"] = "Mint";
    ItemCondition["NearMint"] = "NearMint";
    ItemCondition["Excellent"] = "Excellent";
    ItemCondition["VeryGood"] = "VeryGood";
    ItemCondition["Good"] = "Good";
    ItemCondition["Fair"] = "Fair";
    ItemCondition["Poor"] = "Poor";
    ItemCondition["Damaged"] = "Damaged";
})(ItemCondition || (exports.ItemCondition = ItemCondition = {}));
// =====================================================
// USER COLLECTION DTOs
// =====================================================
class CreateUserCollectionDto {
}
exports.CreateUserCollectionDto = CreateUserCollectionDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'uuid-user-id' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "UserId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'uuid-collection-id' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "CollectionId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: OwnershipStatus,
        example: OwnershipStatus.Active,
        description: 'Defaults to Active if not provided',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(OwnershipStatus),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "Status", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: AcquisitionType,
        example: AcquisitionType.Purchase,
        description: 'Defaults to ManualEntry if not provided',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(AcquisitionType),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "AcquisitionType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: ItemCondition,
        example: ItemCondition.Mint,
        description: 'Defaults to NearMint if not provided',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(ItemCondition),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "Condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 99.99 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateUserCollectionDto.prototype, "PricePaid", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'USD' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 3),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "Currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 120.50 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateUserCollectionDto.prototype, "CurrentEstimatedValue", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Safe Box A' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "Location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Shelf 2, Row 3' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "StorageReference", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'copia 1' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "Nickname", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'First edition in perfect condition' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "Notes", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Holographic cover variant' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "SpecialCharacteristics", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'uuid-user-id' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "CreatedBy", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'uuid-transaction-id' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserCollectionDto.prototype, "SourceTransactionId", void 0);
class UpdateUserCollectionDto {
}
exports.UpdateUserCollectionDto = UpdateUserCollectionDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: OwnershipStatus,
        example: OwnershipStatus.Active,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(OwnershipStatus),
    __metadata("design:type", String)
], UpdateUserCollectionDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: AcquisitionType,
        example: AcquisitionType.Purchase,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(AcquisitionType),
    __metadata("design:type", String)
], UpdateUserCollectionDto.prototype, "acquisitionType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: ItemCondition,
        example: ItemCondition.Mint,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(ItemCondition),
    __metadata("design:type", String)
], UpdateUserCollectionDto.prototype, "condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 99.99 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateUserCollectionDto.prototype, "pricePaid", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'USD' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 3),
    __metadata("design:type", String)
], UpdateUserCollectionDto.prototype, "currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 120.50 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateUserCollectionDto.prototype, "currentEstimatedValue", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Safe Box A' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserCollectionDto.prototype, "location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Shelf 2, Row 3' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserCollectionDto.prototype, "storageReference", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'copia 2' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserCollectionDto.prototype, "nickname", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'First edition in perfect condition' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserCollectionDto.prototype, "notes", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Holographic cover variant' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserCollectionDto.prototype, "specialCharacteristics", void 0);
class UserCollectionResponseDto {
}
exports.UserCollectionResponseDto = UserCollectionResponseDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "Id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "UserId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "CollectionId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "Status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "AcquisitionType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "Condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", Number)
], UserCollectionResponseDto.prototype, "PricePaid", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "Currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", Number)
], UserCollectionResponseDto.prototype, "CurrentEstimatedValue", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "Location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "StorageReference", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "Nickname", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "Notes", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "SpecialCharacteristics", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", Date)
], UserCollectionResponseDto.prototype, "CreatedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", Date)
], UserCollectionResponseDto.prototype, "UpdatedAt", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "CreatedBy", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserCollectionResponseDto.prototype, "SourceTransactionId", void 0);
// =====================================================
// USER ITEM DTOs
// =====================================================
class CreateUserItemDto {
}
exports.CreateUserItemDto = CreateUserItemDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'uuid-user-id' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "UserId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'uuid-item-id' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "ItemId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'uuid-user-collection-id', description: 'Optional: Link this item to a specific collection copy' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "UserCollectionId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: OwnershipStatus,
        example: OwnershipStatus.Active,
        description: 'Defaults to Active if not provided',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(OwnershipStatus),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "Status", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: AcquisitionType,
        example: AcquisitionType.Purchase,
        description: 'Defaults to ManualEntry if not provided',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(AcquisitionType),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "AcquisitionType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: ItemCondition,
        example: ItemCondition.Mint,
        description: 'Defaults to NearMint if not provided',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(ItemCondition),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "Condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 49.99 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateUserItemDto.prototype, "PricePaid", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'USD' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 3),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "Currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 75.50 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateUserItemDto.prototype, "CurrentEstimatedValue", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Display Case 1' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "Location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Top Shelf' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "StorageReference", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'copia 1' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "Nickname", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Graded PSA 10' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "Notes", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'First printing error' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "SpecialCharacteristics", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'uuid-user-id' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "CreatedBy", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'uuid-transaction-id' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserItemDto.prototype, "SourceTransactionId", void 0);
class UpdateUserItemDto {
}
exports.UpdateUserItemDto = UpdateUserItemDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: OwnershipStatus,
        example: OwnershipStatus.Active,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(OwnershipStatus),
    __metadata("design:type", String)
], UpdateUserItemDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: AcquisitionType,
        example: AcquisitionType.Purchase,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(AcquisitionType),
    __metadata("design:type", String)
], UpdateUserItemDto.prototype, "acquisitionType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: ItemCondition,
        example: ItemCondition.Mint,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(ItemCondition),
    __metadata("design:type", String)
], UpdateUserItemDto.prototype, "condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 49.99 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateUserItemDto.prototype, "pricePaid", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'USD' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 3),
    __metadata("design:type", String)
], UpdateUserItemDto.prototype, "currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 75.50 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateUserItemDto.prototype, "currentEstimatedValue", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Display Case 1' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserItemDto.prototype, "location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Top Shelf' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserItemDto.prototype, "storageReference", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'copia 2' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserItemDto.prototype, "nickname", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Graded PSA 10' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserItemDto.prototype, "notes", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'First printing error' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserItemDto.prototype, "specialCharacteristics", void 0);
class UserItemResponseDto {
}
exports.UserItemResponseDto = UserItemResponseDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "Id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "UserId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "ItemId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "UserCollectionId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "Status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "AcquisitionType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "Condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", Number)
], UserItemResponseDto.prototype, "PricePaid", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "Currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", Number)
], UserItemResponseDto.prototype, "CurrentEstimatedValue", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "Location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "StorageReference", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "Nickname", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "Notes", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "SpecialCharacteristics", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", Date)
], UserItemResponseDto.prototype, "CreatedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", Date)
], UserItemResponseDto.prototype, "UpdatedAt", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "CreatedBy", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemResponseDto.prototype, "SourceTransactionId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: () => UserCollectionResponseDto }),
    __metadata("design:type", UserCollectionResponseDto)
], UserItemResponseDto.prototype, "userCollection", void 0);
// =====================================================
// USER ITEM VERSION DTOs
// =====================================================
class CreateUserItemVersionDto {
}
exports.CreateUserItemVersionDto = CreateUserItemVersionDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'uuid-user-id' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "UserId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'uuid-item-version-id' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "ItemVersionId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: OwnershipStatus,
        example: OwnershipStatus.Active,
        description: 'Defaults to Active if not provided',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(OwnershipStatus),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "Status", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: AcquisitionType,
        example: AcquisitionType.Purchase,
        description: 'Defaults to ManualEntry if not provided',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(AcquisitionType),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "AcquisitionType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: ItemCondition,
        example: ItemCondition.Mint,
        description: 'Defaults to NearMint if not provided',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(ItemCondition),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "Condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 149.99 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateUserItemVersionDto.prototype, "PricePaid", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'USD' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 3),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "Currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 250.00 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateUserItemVersionDto.prototype, "CurrentEstimatedValue", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Vault' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "Location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Locked Case A' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "StorageReference", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'copia 1' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "Nickname", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Rare hologram variant' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "Notes", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Gold ink variant, serial numbered' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "SpecialCharacteristics", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'uuid-user-id' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "CreatedBy", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'uuid-transaction-id' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserItemVersionDto.prototype, "SourceTransactionId", void 0);
class UpdateUserItemVersionDto {
}
exports.UpdateUserItemVersionDto = UpdateUserItemVersionDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: OwnershipStatus,
        example: OwnershipStatus.Active,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(OwnershipStatus),
    __metadata("design:type", String)
], UpdateUserItemVersionDto.prototype, "Status", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: AcquisitionType,
        example: AcquisitionType.Purchase,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(AcquisitionType),
    __metadata("design:type", String)
], UpdateUserItemVersionDto.prototype, "AcquisitionType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: ItemCondition,
        example: ItemCondition.Mint,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(ItemCondition),
    __metadata("design:type", String)
], UpdateUserItemVersionDto.prototype, "Condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 149.99 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateUserItemVersionDto.prototype, "PricePaid", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'USD' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 3),
    __metadata("design:type", String)
], UpdateUserItemVersionDto.prototype, "Currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 250.00 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateUserItemVersionDto.prototype, "CurrentEstimatedValue", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Vault' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserItemVersionDto.prototype, "Location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Locked Case A' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserItemVersionDto.prototype, "StorageReference", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'copia 2' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserItemVersionDto.prototype, "Nickname", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Rare hologram variant' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserItemVersionDto.prototype, "Notes", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Gold ink variant, serial numbered' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserItemVersionDto.prototype, "SpecialCharacteristics", void 0);
class UserItemVersionResponseDto {
}
exports.UserItemVersionResponseDto = UserItemVersionResponseDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "Id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "UserId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "ItemVersionId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "Status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "AcquisitionType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "Condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", Number)
], UserItemVersionResponseDto.prototype, "PricePaid", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "Currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", Number)
], UserItemVersionResponseDto.prototype, "CurrentEstimatedValue", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "Location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "StorageReference", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "Nickname", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "Notes", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "SpecialCharacteristics", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", Date)
], UserItemVersionResponseDto.prototype, "CreatedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", Date)
], UserItemVersionResponseDto.prototype, "UpdatedAt", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "CreatedBy", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    __metadata("design:type", String)
], UserItemVersionResponseDto.prototype, "SourceTransactionId", void 0);
