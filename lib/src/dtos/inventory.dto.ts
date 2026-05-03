import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsArray,
    IsEnum,
    IsNumber,
    IsOptional,
    IsString,
    IsUUID,
    Length,
    MaxLength,
    Min,
    ValidateNested
} from 'class-validator';
import { InventoryImageDto, InventoryImageInputDto } from './image.dto';

// Enums
export enum OwnershipStatus {
  Pending = 'Pending',
  New = 'New',
  Active = 'Active',
  ForSale = 'ForSale',
  ForTrade = 'ForTrade',
  ForAuction = 'ForAuction',
  Trading = 'Trading',
  Inactive = 'Inactive',
}

export enum AcquisitionType {
  Purchase = 'Purchase',
  Trade = 'Trade',
  Gift = 'Gift',
  Reward = 'Reward',
  PackOpening = 'PackOpening',
  Inheritance = 'Inheritance',
  Promotion = 'Promotion',
  ManualEntry = 'ManualEntry',
}

export enum ItemCondition {
  FactorySealed = 'FactorySealed',
  Mint = 'Mint',
  NearMint = 'NearMint',
  Excellent = 'Excellent',
  VeryGood = 'VeryGood',
  Good = 'Good',
  Fair = 'Fair',
  Poor = 'Poor',
  Damaged = 'Damaged',
}

// =====================================================
// USER COLLECTION DTOs
// =====================================================

export class CreateUserCollectionDto {
  @ApiProperty({ example: 'uuid-user-id' })
  @IsOptional()
  @IsUUID()
  UserId?: string;

  @ApiProperty({ example: 'uuid-collection-id' })
  @IsUUID()
  CollectionId: string;

  @ApiPropertyOptional({
    enum: OwnershipStatus,
    example: OwnershipStatus.Active,
    description: 'Defaults to Active if not provided',
  })
  @IsOptional()
  @IsEnum(OwnershipStatus)
  Status?: OwnershipStatus;

  @ApiPropertyOptional({
    enum: AcquisitionType,
    example: AcquisitionType.Purchase,
    description: 'Defaults to ManualEntry if not provided',
  })
  @IsOptional()
  @IsEnum(AcquisitionType)
  AcquisitionType?: AcquisitionType;

  @ApiPropertyOptional({
    enum: ItemCondition,
    example: ItemCondition.Mint,
    description: 'Defaults to NearMint if not provided',
  })
  @IsOptional()
  @IsEnum(ItemCondition)
  Condition?: ItemCondition;

  @ApiPropertyOptional({ example: 99.99 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  PricePaid?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  Currency?: string;

  @ApiPropertyOptional({ example: 120.50 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  CurrentEstimatedValue?: number;

  @ApiPropertyOptional({ example: 'Safe Box A' })
  @IsOptional()
  @IsString()
  Location?: string;

  @ApiPropertyOptional({ example: 'Shelf 2, Row 3' })
  @IsOptional()
  @IsString()
  StorageReference?: string;

  @ApiPropertyOptional({ example: 'copia 1' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  Nickname?: string;

  @ApiPropertyOptional({ example: 'First edition in perfect condition' })
  @IsOptional()
  @IsString()
  Notes?: string;

  @ApiPropertyOptional({ example: 'Holographic cover variant' })
  @IsOptional()
  @IsString()
  SpecialCharacteristics?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary inventory image URL' })
  @IsOptional()
  @IsString()
  InventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [InventoryImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InventoryImageInputDto)
  InventoryImages?: InventoryImageInputDto[];

  @ApiPropertyOptional({ example: 'uuid-user-id' })
  @IsOptional()
  @IsUUID()
  CreatedBy?: string;

  @ApiPropertyOptional({ example: 'uuid-transaction-id' })
  @IsOptional()
  @IsUUID()
  SourceTransactionId?: string;
}

export class UpdateUserCollectionDto {
  @ApiPropertyOptional({
    enum: OwnershipStatus,
    example: OwnershipStatus.Active,
  })
  @IsOptional()
  @IsEnum(OwnershipStatus)
  Status?: OwnershipStatus;

  @ApiPropertyOptional({
    enum: AcquisitionType,
    example: AcquisitionType.Purchase,
  })
  @IsOptional()
  @IsEnum(AcquisitionType)
  AcquisitionType?: AcquisitionType;

  @ApiPropertyOptional({
    enum: ItemCondition,
    example: ItemCondition.Mint,
  })
  @IsOptional()
  @IsEnum(ItemCondition)
  Condition?: ItemCondition;

  @ApiPropertyOptional({ example: 99.99 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  PricePaid?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  Currency?: string;

  @ApiPropertyOptional({ example: 120.50 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  CurrentEstimatedValue?: number;

  @ApiPropertyOptional({ example: 'Safe Box A' })
  @IsOptional()
  @IsString()
  Location?: string;

  @ApiPropertyOptional({ example: 'Shelf 2, Row 3' })
  @IsOptional()
  @IsString()
  StorageReference?: string;

  @ApiPropertyOptional({ example: 'copia 2' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  Nickname?: string;

  @ApiPropertyOptional({ example: 'First edition in perfect condition' })
  @IsOptional()
  @IsString()
  Notes?: string;

  @ApiPropertyOptional({ example: 'Holographic cover variant' })
  @IsOptional()
  @IsString()
  SpecialCharacteristics?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary inventory image URL' })
  @IsOptional()
  @IsString()
  InventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [InventoryImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InventoryImageInputDto)
  InventoryImages?: InventoryImageInputDto[];
}

export class UserCollectionResponseDto {
  @ApiProperty()
  Id: string;

  @ApiProperty()
  UserId: string;

  @ApiProperty()
  CollectionId: string;

  @ApiProperty()
  Status: OwnershipStatus;

  @ApiProperty()
  AcquisitionType: AcquisitionType;

  @ApiProperty()
  Condition: ItemCondition;

  @ApiPropertyOptional()
  PricePaid?: number;

  @ApiPropertyOptional()
  Currency?: string;

  @ApiPropertyOptional()
  CurrentEstimatedValue?: number;

  @ApiPropertyOptional()
  Location?: string;

  @ApiPropertyOptional()
  StorageReference?: string;

  @ApiPropertyOptional()
  Nickname?: string;

  @ApiPropertyOptional()
  Notes?: string;

  @ApiPropertyOptional()
  SpecialCharacteristics?: string;

  @ApiProperty()
  CreatedAt: Date;

  @ApiProperty()
  UpdatedAt: Date;

  @ApiPropertyOptional()
  CreatedBy?: string;

  @ApiPropertyOptional()
  SourceTransactionId?: string;

  @ApiPropertyOptional({ description: 'Total de items requeridos para completar la colección' })
  totalItemsCount?: number;

  @ApiPropertyOptional({ description: 'Items que el usuario ya tiene para esta copia de colección' })
  ownedItemsCount?: number;

  @ApiPropertyOptional({ description: 'Items faltantes para completar esta copia de colección' })
  missingItemsCount?: number;

  @ApiPropertyOptional({ description: 'Cantidad de copias de la misma colección que posee el usuario' })
  copiesCount?: number;

  @ApiPropertyOptional({ description: 'Porcentaje de completitud de la colección (0-100)' })
  completionPercentage?: number;

  @ApiPropertyOptional({ description: 'URL de la imagen principal propia del inventario' })
  InventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => InventoryImageDto })
  InventoryPrimaryImage?: InventoryImageDto;

  @ApiPropertyOptional({ type: () => [InventoryImageDto] })
  InventoryImages?: InventoryImageDto[];
}

// =====================================================
// USER ITEM DTOs
// =====================================================

export class CreateUserItemDto {
  @ApiProperty({ example: 'uuid-user-id' })
  @IsOptional()
  @IsUUID()
  UserId?: string;

  @ApiProperty({ example: 'uuid-item-id' })
  @IsUUID()
  ItemId: string;

  @ApiPropertyOptional({ example: 'uuid-user-collection-id', description: 'Optional: Link this item to a specific collection copy' })
  @IsOptional()
  @IsUUID()
  UserCollectionId?: string;

  @ApiPropertyOptional({
    enum: OwnershipStatus,
    example: OwnershipStatus.Active,
    description: 'Defaults to Active if not provided',
  })
  @IsOptional()
  @IsEnum(OwnershipStatus)
  Status?: OwnershipStatus;

  @ApiPropertyOptional({
    enum: AcquisitionType,
    example: AcquisitionType.Purchase,
    description: 'Defaults to ManualEntry if not provided',
  })
  @IsOptional()
  @IsEnum(AcquisitionType)
  AcquisitionType?: AcquisitionType;

  @ApiPropertyOptional({
    enum: ItemCondition,
    example: ItemCondition.Mint,
    description: 'Defaults to NearMint if not provided',
  })
  @IsOptional()
  @IsEnum(ItemCondition)
  Condition?: ItemCondition;

  @ApiPropertyOptional({ example: 49.99 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  PricePaid?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  Currency?: string;

  @ApiPropertyOptional({ example: 75.50 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  CurrentEstimatedValue?: number;

  @ApiPropertyOptional({ example: 'Display Case 1' })
  @IsOptional()
  @IsString()
  Location?: string;

  @ApiPropertyOptional({ example: 'Top Shelf' })
  @IsOptional()
  @IsString()
  StorageReference?: string;

  @ApiPropertyOptional({ example: 'copia 1' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  Nickname?: string;

  @ApiPropertyOptional({ example: 'Graded PSA 10' })
  @IsOptional()
  @IsString()
  Notes?: string;

  @ApiPropertyOptional({ example: 'First printing error' })
  @IsOptional()
  @IsString()
  SpecialCharacteristics?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary inventory image URL' })
  @IsOptional()
  @IsString()
  InventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [InventoryImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InventoryImageInputDto)
  InventoryImages?: InventoryImageInputDto[];

  @ApiPropertyOptional({ example: 'uuid-user-id' })
  @IsOptional()
  @IsUUID()
  CreatedBy?: string;

  @ApiPropertyOptional({ example: 'uuid-transaction-id' })
  @IsOptional()
  @IsUUID()
  SourceTransactionId?: string;
}

export class BulkUserItemEntryDto {
  @ApiProperty({ example: 'uuid-item-id' })
  @IsUUID()
  ItemId: string;

  @ApiPropertyOptional({ example: 'uuid-user-collection-id' })
  @IsOptional()
  @IsUUID()
  UserCollectionId?: string;

  @ApiPropertyOptional({ example: 1, description: 'Number of copies to create for this item (defaults to 1, max 50 per entry)' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  Count?: number;

  @ApiPropertyOptional({ enum: OwnershipStatus, example: OwnershipStatus.Active })
  @IsOptional()
  @IsEnum(OwnershipStatus)
  Status?: OwnershipStatus;

  @ApiPropertyOptional({ enum: ItemCondition, example: ItemCondition.NearMint })
  @IsOptional()
  @IsEnum(ItemCondition)
  Condition?: ItemCondition;

  @ApiPropertyOptional({ enum: AcquisitionType, example: AcquisitionType.ManualEntry })
  @IsOptional()
  @IsEnum(AcquisitionType)
  AcquisitionType?: AcquisitionType;
}

export class BulkCreateUserItemsDto {
  @ApiPropertyOptional({ example: 'uuid-user-id', description: 'Resolved server-side from the actor; ignored if provided' })
  @IsOptional()
  @IsUUID()
  UserId?: string;

  @ApiProperty({ type: () => [BulkUserItemEntryDto], description: 'Items to add. Same ItemId may repeat or use Count for multiple copies.' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkUserItemEntryDto)
  Entries: BulkUserItemEntryDto[];
}

export class BulkCreateUserItemsResponseDto {
  @ApiProperty({ example: 12 })
  Created: number;

  @ApiProperty({ example: { 'item-uuid-1': 2, 'item-uuid-2': 1 }, description: 'Map of itemId to total copies the user now owns' })
  CopiesByItemId: Record<string, number>;
}

export class UpdateUserItemDto {
  @ApiPropertyOptional({
    enum: OwnershipStatus,
    example: OwnershipStatus.Active,
  })
  @IsOptional()
  @IsEnum(OwnershipStatus)
  Status?: OwnershipStatus;

  @ApiPropertyOptional({
    enum: AcquisitionType,
    example: AcquisitionType.Purchase,
  })
  @IsOptional()
  @IsEnum(AcquisitionType)
  AcquisitionType?: AcquisitionType;

  @ApiPropertyOptional({
    enum: ItemCondition,
    example: ItemCondition.Mint,
  })
  @IsOptional()
  @IsEnum(ItemCondition)
  Condition?: ItemCondition;

  @ApiPropertyOptional({ example: 49.99 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  PricePaid?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  Currency?: string;

  @ApiPropertyOptional({ example: 75.50 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  CurrentEstimatedValue?: number;

  @ApiPropertyOptional({ example: 'Display Case 1' })
  @IsOptional()
  @IsString()
  Location?: string;

  @ApiPropertyOptional({ example: 'Top Shelf' })
  @IsOptional()
  @IsString()
  StorageReference?: string;

  @ApiPropertyOptional({ example: 'copia 2' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  Nickname?: string;

  @ApiPropertyOptional({ example: 'Graded PSA 10' })
  @IsOptional()
  @IsString()
  Notes?: string;

  @ApiPropertyOptional({ example: 'First printing error' })
  @IsOptional()
  @IsString()
  SpecialCharacteristics?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary inventory image URL' })
  @IsOptional()
  @IsString()
  InventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [InventoryImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InventoryImageInputDto)
  InventoryImages?: InventoryImageInputDto[];
}

export class UserItemResponseDto {
  @ApiProperty()
  Id: string;

  @ApiProperty()
  UserId: string;

  @ApiProperty()
  ItemId: string;

  @ApiPropertyOptional()
  UserCollectionId?: string;

  @ApiProperty()
  Status: OwnershipStatus;

  @ApiProperty()
  AcquisitionType: AcquisitionType;

  @ApiProperty()
  Condition: ItemCondition;

  @ApiPropertyOptional()
  PricePaid?: number;

  @ApiPropertyOptional()
  Currency?: string;

  @ApiPropertyOptional()
  CurrentEstimatedValue?: number;

  @ApiPropertyOptional()
  Location?: string;

  @ApiPropertyOptional()
  StorageReference?: string;

  @ApiPropertyOptional()
  Nickname?: string;

  @ApiPropertyOptional()
  Notes?: string;

  @ApiPropertyOptional()
  SpecialCharacteristics?: string;

  @ApiProperty()
  CreatedAt: Date;

  @ApiProperty()
  UpdatedAt: Date;

  @ApiPropertyOptional()
  CreatedBy?: string;

  @ApiPropertyOptional()
  SourceTransactionId?: string;

  @ApiPropertyOptional({ type: () => UserCollectionResponseDto })
  userCollection?: UserCollectionResponseDto;

  @ApiPropertyOptional({ description: 'URL de la imagen principal propia del inventario' })
  InventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => InventoryImageDto })
  InventoryPrimaryImage?: InventoryImageDto;

  @ApiPropertyOptional({ type: () => [InventoryImageDto] })
  InventoryImages?: InventoryImageDto[];
}

// =====================================================
// USER ITEM VERSION DTOs
// =====================================================

export class CreateUserItemVersionDto {
  @ApiProperty({ example: 'uuid-user-id' })
  @IsOptional()
  @IsUUID()
  UserId?: string;

  @ApiProperty({ example: 'uuid-item-version-id' })
  @IsUUID()
  ItemVersionId: string;

  @ApiPropertyOptional({
    enum: OwnershipStatus,
    example: OwnershipStatus.Active,
    description: 'Defaults to Active if not provided',
  })
  @IsOptional()
  @IsEnum(OwnershipStatus)
  Status?: OwnershipStatus;

  @ApiPropertyOptional({
    enum: AcquisitionType,
    example: AcquisitionType.Purchase,
    description: 'Defaults to ManualEntry if not provided',
  })
  @IsOptional()
  @IsEnum(AcquisitionType)
  AcquisitionType?: AcquisitionType;

  @ApiPropertyOptional({
    enum: ItemCondition,
    example: ItemCondition.Mint,
    description: 'Defaults to NearMint if not provided',
  })
  @IsOptional()
  @IsEnum(ItemCondition)
  Condition?: ItemCondition;

  @ApiPropertyOptional({ example: 149.99 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  PricePaid?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  Currency?: string;

  @ApiPropertyOptional({ example: 250.00 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  CurrentEstimatedValue?: number;

  @ApiPropertyOptional({ example: 'Vault' })
  @IsOptional()
  @IsString()
  Location?: string;

  @ApiPropertyOptional({ example: 'Locked Case A' })
  @IsOptional()
  @IsString()
  StorageReference?: string;

  @ApiPropertyOptional({ example: 'copia 1' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  Nickname?: string;

  @ApiPropertyOptional({ example: 'Rare hologram variant' })
  @IsOptional()
  @IsString()
  Notes?: string;

  @ApiPropertyOptional({ example: 'Gold ink variant, serial numbered' })
  @IsOptional()
  @IsString()
  SpecialCharacteristics?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary inventory image URL' })
  @IsOptional()
  @IsString()
  InventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [InventoryImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InventoryImageInputDto)
  InventoryImages?: InventoryImageInputDto[];

  @ApiPropertyOptional({ example: 'uuid-user-id' })
  @IsOptional()
  @IsUUID()
  CreatedBy?: string;

  @ApiPropertyOptional({ example: 'uuid-transaction-id' })
  @IsOptional()
  @IsUUID()
  SourceTransactionId?: string;
}

export class UpdateUserItemVersionDto {
  @ApiPropertyOptional({
    enum: OwnershipStatus,
    example: OwnershipStatus.Active,
  })
  @IsOptional()
  @IsEnum(OwnershipStatus)
  Status?: OwnershipStatus;

  @ApiPropertyOptional({
    enum: AcquisitionType,
    example: AcquisitionType.Purchase,
  })
  @IsOptional()
  @IsEnum(AcquisitionType)
  AcquisitionType?: AcquisitionType;

  @ApiPropertyOptional({
    enum: ItemCondition,
    example: ItemCondition.Mint,
  })
  @IsOptional()
  @IsEnum(ItemCondition)
  Condition?: ItemCondition;

  @ApiPropertyOptional({ example: 149.99 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  PricePaid?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  Currency?: string;

  @ApiPropertyOptional({ example: 250.00 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  CurrentEstimatedValue?: number;

  @ApiPropertyOptional({ example: 'Vault' })
  @IsOptional()
  @IsString()
  Location?: string;

  @ApiPropertyOptional({ example: 'Locked Case A' })
  @IsOptional()
  @IsString()
  StorageReference?: string;

  @ApiPropertyOptional({ example: 'copia 2' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  Nickname?: string;

  @ApiPropertyOptional({ example: 'Rare hologram variant' })
  @IsOptional()
  @IsString()
  Notes?: string;

  @ApiPropertyOptional({ example: 'Gold ink variant, serial numbered' })
  @IsOptional()
  @IsString()
  SpecialCharacteristics?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary inventory image URL' })
  @IsOptional()
  @IsString()
  InventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [InventoryImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InventoryImageInputDto)
  InventoryImages?: InventoryImageInputDto[];
}

export class UserItemVersionResponseDto {
  @ApiProperty()
  Id: string;

  @ApiProperty()
  UserId: string;

  @ApiProperty()
  ItemVersionId: string;

  @ApiProperty()
  Status: OwnershipStatus;

  @ApiProperty()
  AcquisitionType: AcquisitionType;

  @ApiProperty()
  Condition: ItemCondition;

  @ApiPropertyOptional()
  PricePaid?: number;

  @ApiPropertyOptional()
  Currency?: string;

  @ApiPropertyOptional()
  CurrentEstimatedValue?: number;

  @ApiPropertyOptional()
  Location?: string;

  @ApiPropertyOptional()
  StorageReference?: string;

  @ApiPropertyOptional()
  Nickname?: string;

  @ApiPropertyOptional()
  Notes?: string;

  @ApiPropertyOptional()
  SpecialCharacteristics?: string;

  @ApiProperty()
  CreatedAt: Date;

  @ApiProperty()
  UpdatedAt: Date;

  @ApiPropertyOptional()
  CreatedBy?: string;

  @ApiPropertyOptional()
  SourceTransactionId?: string;

  @ApiPropertyOptional({ description: 'URL de la imagen principal propia del inventario' })
  InventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => InventoryImageDto })
  InventoryPrimaryImage?: InventoryImageDto;

  @ApiPropertyOptional({ type: () => [InventoryImageDto] })
  InventoryImages?: InventoryImageDto[];
}
