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
  Unclassified = 'Unclassified',
  ForSale = 'ForSale',
  ForTrade = 'ForTrade',
  ForAuction = 'ForAuction',
  Trading = 'Trading',
  Inactive = 'Inactive',
}

export enum AcquisitionType {
  None = 'None',
  Purchase = 'Purchase',
  Trade = 'Trade',
  Gift = 'Gift',
  Reward = 'Reward',
  PackOpening = 'PackOpening',
  Inheritance = 'Inheritance',
  Promotion = 'Promotion',
  ManualEntry = 'ManualEntry',
  BundledWithCollection = 'BundledWithCollection',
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
    description: 'Defaults to None if not provided',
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
  TotalItemsCount?: number;

  @ApiPropertyOptional({ description: 'Items que el usuario ya tiene para esta copia de colección' })
  OwnedItemsCount?: number;

  @ApiPropertyOptional({ description: 'Items faltantes para completar esta copia de colección' })
  MissingItemsCount?: number;

  @ApiPropertyOptional({ description: 'Cantidad de copias de la misma colección que posee el usuario' })
  CopiesCount?: number;

  @ApiPropertyOptional({ description: 'Porcentaje de completitud de la colección (0-100)' })
  CompletionPercentage?: number;

  @ApiPropertyOptional({ description: 'Cantidad de items nuevos pendientes dentro de esta colección' })
  IncomingNewItemsCount?: number;

  @ApiPropertyOptional({ description: 'Cantidad de filas nuevas pendientes dentro de esta colección' })
  IncomingNewRowsCount?: number;

  @ApiPropertyOptional({ description: 'Indica si existen items nuevos pendientes en esta colección' })
  HasIncomingNewItems?: boolean;

  @ApiPropertyOptional({
    description: 'Resumen de valoración de la colección del usuario',
    type: 'object',
    additionalProperties: false,
    properties: {
      TotalPricePaid: { type: 'number', nullable: true },
      TotalEstimatedValue: { type: 'number', nullable: true },
      AppraisedItemsCount: { type: 'number', nullable: true },
      UnappraisedItemsCount: { type: 'number', nullable: true },
    },
  })
  ValueSummary?: {
    TotalPricePaid?: number;
    TotalEstimatedValue?: number;
    AppraisedItemsCount?: number;
    UnappraisedItemsCount?: number;
  };

  @ApiPropertyOptional({ description: 'URL de la imagen principal propia del inventario' })
  InventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => InventoryImageDto })
  InventoryPrimaryImage?: InventoryImageDto;

  @ApiPropertyOptional({ type: () => [InventoryImageDto] })
  InventoryImages?: InventoryImageDto[];

  @ApiPropertyOptional({
    description: 'Plantilla de item asociada a la copia de inventario',
    type: 'object',
    additionalProperties: false,
    properties: {
      Id: { type: 'string' },
      Number: { oneOf: [{ type: 'string' }, { type: 'number' }], nullable: true },
      Year: { type: 'number', nullable: true },
      Name: { type: 'string' },
      Slug: { type: 'string', nullable: true },
      ImageUrl: { type: 'string', nullable: true },
      Description: { type: 'string', nullable: true },
      Rarity: { type: 'string', nullable: true },
      Subset: { type: 'string', nullable: true },
      IsChase: { type: 'boolean', nullable: true },
      IsPromo: { type: 'boolean', nullable: true },
      IsError: { type: 'boolean', nullable: true },
      MarketPriceMin: { type: 'number', nullable: true },
      MarketPriceMax: { type: 'number', nullable: true },
      MarketPriceAvg: { type: 'number', nullable: true },
      MarketPriceMedian: { type: 'number', nullable: true },
      MarketPriceCurrency: { type: 'string', nullable: true },
      MarketPriceCount: { type: 'number', nullable: true },
      LastTransactionPrice: { type: 'number', nullable: true },
      LastTransactionAt: { type: 'string', format: 'date-time', nullable: true },
      LastTransactionCurrency: { type: 'string', nullable: true },
      TotalOwners: { type: 'number', nullable: true },
      TotalListings: { type: 'number', nullable: true },
      TotalCopiesReported: { type: 'number', nullable: true },
      ListingsForSaleCount: { type: 'number', nullable: true },
      ListingsForTradeCount: { type: 'number', nullable: true },
      ListingsForAuctionCount: { type: 'number', nullable: true },
      WishlistCount: { type: 'number', nullable: true },
      AdvisorTrackedCount: { type: 'number', nullable: true },
      ListingsCreatedCount: { type: 'number', nullable: true },
      ListingsRemovedCount: { type: 'number', nullable: true },
      ClosedListingsCount: { type: 'number', nullable: true },
      TotalListingDurationSeconds: { type: 'number', nullable: true },
      FirstListingAt: { type: 'string', format: 'date-time', nullable: true },
      LastListingAt: { type: 'string', format: 'date-time', nullable: true },
      FirstDelistAt: { type: 'string', format: 'date-time', nullable: true },
      LastDelistAt: { type: 'string', format: 'date-time', nullable: true },
      SalePrice: { type: 'number', nullable: true },
      AuctionMinimum: { type: 'number', nullable: true },
      TotalTransactionsCount: { type: 'number', nullable: true },
      TotalVolumeTraded: { type: 'number', nullable: true },
      FirstTransactionAt: { type: 'string', format: 'date-time', nullable: true },
      RarityScore: { type: 'number', nullable: true },
      CollectionId: { type: 'string' },
      CollectionName: { type: 'string', nullable: true },
      PublisherName: { type: 'string', nullable: true },
    },
  })
  Item?: Record<string, unknown>;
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

  @ApiPropertyOptional({ example: 'uuid-item-version-id', description: 'Optional: classify this copy as a specific catalog version' })
  @IsOptional()
  @IsUUID()
  ItemVersionId?: string;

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

  @ApiPropertyOptional({ example: 'uuid-item-version-id', description: 'Optional: classify the created copies as a specific catalog version' })
  @IsOptional()
  @IsUUID()
  ItemVersionId?: string;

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

  @ApiPropertyOptional({ example: 'USD', description: 'ISO 4217 currency code to seed the created copies with' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  Currency?: string;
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

  @ApiPropertyOptional({ example: 'uuid-item-version-id', description: 'Set or change the classified version. Use null/empty to clear.', nullable: true })
  @IsOptional()
  ItemVersionId?: string | null;

  @ApiPropertyOptional({
    example: 'uuid-user-collection-id',
    description: 'Bind the UserItem to a specific UserCollection. Used when activating a floating NEW copy across multiple UserCollections of the same template. Use null to unbind.',
    nullable: true,
  })
  @IsOptional()
  UserCollectionId?: string | null;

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

  @ApiPropertyOptional({ description: 'When set, this copy is classified as a specific catalog version' })
  ItemVersionId?: string | null;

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
