import { ApiProperty } from '@nestjs/swagger';

// =====================================================
// TRADING DTOs
// =====================================================

export class TradingItemDto {
  @ApiProperty({ description: 'ID del registro de inventario (UserCollection o UserItem)' })
  Id: string;

  @ApiProperty({ enum: ['collection', 'item', 'itemVersion'], description: 'Tipo de entidad' })
  Type: 'collection' | 'item' | 'itemVersion';

  @ApiProperty({ description: 'ID del usuario dueño del item' })
  UserId: string;

  @ApiProperty({
    enum: ['ForSale', 'ForTrade', 'ForAuction', 'Trading'],
    description: 'Estado del item en trading',
  })
  Status: 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';

  @ApiProperty({ description: 'ID de la entidad (CollectionId o ItemId)' })
  EntityId: string;

  @ApiProperty({ required: false, description: 'ID de colección asociada al listing' })
  CollectionId?: string;

  @ApiProperty({ description: 'Nombre del item o colección' })
  Name: string;

  @ApiProperty({ description: 'Slug del item o colección' })
  Slug: string;

  @ApiProperty({ description: 'URL de la imagen' })
  ImageUrl: string;

  @ApiProperty({ required: false, description: 'Número del item (solo para items)' })
  ItemNumber?: string;

  @ApiProperty({ description: 'Nombre de la colección' })
  CollectionName?: string;

  @ApiProperty({ required: false, description: 'Año de la colección' })
  CollectionYear?: number;

  @ApiProperty({ required: false, description: 'Total de ítems en la colección de plantilla' })
  ItemsCount?: number;

  @ApiProperty({ required: false, description: 'Total de ítems en inventario para esa colección' })
  OwnedItemsCount?: number;

  @ApiProperty({ required: false, description: 'Rareza' })
  Rarity?: string;

  @ApiProperty({ required: false, description: 'Nombre del tipo (solo para collections)' })
  TypeName?: string;

  @ApiProperty({ description: 'Condición del item' })
  Condition: string;

  @ApiProperty({ required: false, description: 'Tipo de consecución en inventario' })
  AcquisitionType?: string;

  @ApiProperty({ required: false, description: 'Precio pagado' })
  PricePaid?: number;

  @ApiProperty({ required: false, description: 'Precio de venta asignado en inventario (listing)' })
  AskingPrice?: number;

  @ApiProperty({ required: false, description: 'Mínimo de mercado para esta entidad' })
  MarketMinPrice?: number;

  @ApiProperty({ required: false, description: 'Promedio de mercado para esta entidad' })
  MarketAvgPrice?: number;

  @ApiProperty({ required: false, description: 'Máximo de mercado para esta entidad' })
  MarketMaxPrice?: number;

  @ApiProperty({ required: false, description: 'Valor estimado actual' })
  CurrentEstimatedValue?: number;

  @ApiProperty({ required: false, description: 'Valor de mercado desde plantilla (item/itemVersion)' })
  TemplateMarketValue?: number;

  @ApiProperty({ required: false, description: 'Valor de inventario del registro listado' })
  InventoryValue?: number;

  @ApiProperty({ required: false, description: 'Completitud de la colección (0-100)' })
  CollectionCompletion?: number;

  @ApiProperty({ required: false, description: 'Valor de mercado agregado de la colección' })
  CollectionMarketValue?: number;

  @ApiProperty({ required: false, description: 'Valor agregado de inventario para la colección' })
  CollectionInventoryValue?: number;

  @ApiProperty({ description: 'Moneda' })
  Currency: string;

  @ApiProperty({ required: false, description: 'Apodo personalizado' })
  Nickname?: string;

  @ApiProperty({ required: false, description: 'Ubicación física' })
  Location?: string;

  @ApiProperty({ required: false, description: 'Referencia de almacenamiento' })
  StorageReference?: string;

  @ApiProperty({ required: false, description: 'Distancia aproximada al viewer, en kilómetros' })
  DistanceKm?: number;

  @ApiProperty({ required: false, description: 'Etiqueta descriptiva de cercanía para UI' })
  DistanceLabel?: string;

  @ApiProperty({ required: false, description: 'Notas del inventario' })
  Notes?: string;

  @ApiProperty({ required: false, description: 'Características especiales' })
  SpecialCharacteristics?: string;

  @ApiProperty({ required: false, description: 'Descripción bibliográfica' })
  Description?: string;

  @ApiProperty({ required: false, description: 'Editorial/Fabricante' })
  PublisherName?: string;

  @ApiProperty({ required: false, description: 'Edición' })
  Edition?: string;

  @ApiProperty({ required: false, description: 'Serie' })
  Series?: string;

  @ApiProperty({ required: false, description: 'URL oficial' })
  OfficialUrl?: string;

  @ApiProperty({ required: false, description: 'Fecha de lanzamiento' })
  ReleaseDate?: Date;

  @ApiProperty({ required: false, description: 'Edición limitada' })
  IsLimitedEdition?: boolean;

  @ApiProperty({ required: false, description: 'Tirada total' })
  TotalPrintRun?: number;

  @ApiProperty({ required: false, description: 'Subset/colección interna del ítem' })
  Subset?: string;

  @ApiProperty({ required: false, description: 'Es chase' })
  IsChase?: boolean;

  @ApiProperty({ required: false, description: 'Es promo' })
  IsPromo?: boolean;

  @ApiProperty({ required: false, description: 'Es error card/item' })
  IsError?: boolean;

  @ApiProperty({ required: false, description: 'Nombre de versión (itemVersion)' })
  VersionName?: string;

  @ApiProperty({ required: false, description: 'Código de versión (itemVersion)' })
  VersionCode?: string;

  @ApiProperty({ required: false, description: 'Variante de color (itemVersion)' })
  ColorVariant?: string;

  @ApiProperty({ required: false, description: 'Acabado (itemVersion)' })
  Finish?: string;

  @ApiProperty({ required: false, description: 'Rango de serial (itemVersion)' })
  SerialNumberRange?: string;

  @ApiProperty({ required: false, description: 'Detalles de autógrafo (itemVersion)' })
  AutographDetails?: string;

  @ApiProperty({ required: false, description: 'Servicio de gradación (itemVersion)' })
  GradingService?: string;

  @ApiProperty({ required: false, description: 'Valor de gradación (itemVersion)' })
  GradeValue?: string;

  @ApiProperty({ description: 'Fecha de actualización' })
  UpdatedAt: Date;

  @ApiProperty({ description: 'Fecha de creación' })
  CreatedAt: Date;

  @ApiProperty({
    description: 'TRUE si el usuario necesita este item (no lo tiene con Status Active)',
  })
  NeedsItem: boolean;

  @ApiProperty({
    description:
      'TRUE si mutual match: item ForTrade + usuario lo necesita + dueño necesita algo del usuario',
  })
  MutualMatch: boolean;

  @ApiProperty({
    required: false,
    description: 'TRUE si es un match perfecto (ambos tienen exactamente lo que el otro necesita)',
  })
  PerfectMatch?: boolean;

  @ApiProperty({ required: false, description: 'ID del CollectionTag (si aplica)' })
  CollectionTagId?: string;

  @ApiProperty({ required: false, description: 'Nombre del CollectionTag (si aplica)' })
  CollectionTagName?: string;

  @ApiProperty({
    required: false,
    enum: ['none', 'needs', 'mutual', 'chain'],
    description: 'Nivel de matching para el UI',
  })
  MatchLevel?: 'none' | 'needs' | 'mutual' | 'chain';

  @ApiProperty({
    required: false,
    enum: ['none', 'gold', 'orange'],
    description: 'Highlight visual recomendado para la tarjeta',
  })
  Highlight?: 'none' | 'gold' | 'orange';

  @ApiProperty({ required: false, description: 'TRUE si la tarjeta debe pulsar' })
  Pulse?: boolean;

  @ApiProperty({
    required: false,
    enum: ['NA', 'M', 'FM'],
    description: 'Tier de matching para UI: NA (no aplica), M (match), FM (full match)',
  })
  MatchTier?: 'NA' | 'M' | 'FM';

  @ApiProperty({ required: false, type: () => [TradingExchangeOptionDto] })
  ExchangeOptions?: TradingExchangeOptionDto[];

  @ApiProperty({ required: false, type: () => [TradingChainCandidateDto] })
  ChainCandidates?: TradingChainCandidateDto[];
}

export class TradingExchangeOptionDto {
  @ApiProperty({ enum: ['collection', 'item', 'itemVersion'] })
  Type: 'collection' | 'item' | 'itemVersion';

  @ApiProperty({ description: 'ID del registro de inventario del usuario (UserCollection/UserItem/UserItemVersion)' })
  UserItemId: string;

  @ApiProperty({ description: 'ID de la entidad base (CollectionId/ItemId/ItemVersionId)' })
  EntityId: string;

  @ApiProperty({ description: 'Nombre de la entidad' })
  Name: string;

  @ApiProperty({ description: 'URL de imagen' })
  ImageUrl: string;

  @ApiProperty({ required: false, description: 'ID de la colección a la que pertenece la opción' })
  CollectionId?: string;

  @ApiProperty({ required: false, description: 'Nombre de la colección' })
  CollectionName?: string;

  @ApiProperty({ required: false, description: 'Número del item' })
  ItemNumber?: string;

  @ApiProperty({ required: false, description: 'Rareza' })
  Rarity?: string;

  @ApiProperty({ required: false, description: 'Condición del registro de inventario ofrecible' })
  Condition?: string;

  @ApiProperty({ required: false, description: 'Valor estimado del registro de inventario ofrecible' })
  InventoryValue?: number;

  @ApiProperty({ required: false, description: 'Moneda del registro de inventario ofrecible' })
  Currency?: string;
}

export class TradingChainCandidateDto {
  @ApiProperty({ description: 'ID del listing intermediario en la cadena' })
  ViaListingId: string;

  @ApiProperty({ description: 'UserId del dueño intermediario' })
  ViaOwnerId: string;

  @ApiProperty({ enum: ['collection', 'item', 'itemVersion'] })
  ViaType: 'collection' | 'item' | 'itemVersion';

  @ApiProperty({ description: 'ID de la entidad intermediaria' })
  ViaEntityId: string;

  @ApiProperty({ description: 'UserItemId que el usuario ofrece al intermediario' })
  OfferUserItemId: string;
}

export class TradingStatsDto {
  @ApiProperty({ description: 'Total de items en trading' })
  TotalItems: number;

  @ApiProperty({ description: 'Cantidad de items que el usuario necesita' })
  NeedsItemCount: number;

  @ApiProperty({ description: 'Cantidad de mutual matches' })
  MutualMatchCount: number;

  @ApiProperty({ description: 'Cantidad de perfect matches' })
  PerfectMatchCount: number;

  @ApiProperty({ description: 'Items en venta' })
  ForSaleCount: number;

  @ApiProperty({ description: 'Items para intercambio' })
  ForTradeCount: number;

  @ApiProperty({ description: 'Items en subasta' })
  ForAuctionCount: number;
}

export class TradingResponseDto {
  @ApiProperty({ type: [TradingItemDto] })
  Items: TradingItemDto[];

  @ApiProperty({ description: 'Total de items (para paginación)' })
  Total: number;

  @ApiProperty({ required: false, type: TradingStatsDto })
  Stats?: TradingStatsDto;
}
