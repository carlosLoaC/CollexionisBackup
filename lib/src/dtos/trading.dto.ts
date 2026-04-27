import { ApiProperty } from '@nestjs/swagger';

// =====================================================
// TRADING DTOs
// =====================================================

export class TradingItemDto {
  @ApiProperty({ description: 'ID del registro de inventario (UserCollection o UserItem)' })
  id: string;

  @ApiProperty({ enum: ['collection', 'item', 'itemVersion'], description: 'Tipo de entidad' })
  type: 'collection' | 'item' | 'itemVersion';

  @ApiProperty({ description: 'ID del usuario dueño del item' })
  userId: string;

  @ApiProperty({
    enum: ['ForSale', 'ForTrade', 'ForAuction', 'Trading'],
    description: 'Estado del item en trading',
  })
  status: 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';

  @ApiProperty({ description: 'ID de la entidad (CollectionId o ItemId)' })
  entityId: string;

  @ApiProperty({ required: false, description: 'ID de colección asociada al listing' })
  collectionId?: string;

  @ApiProperty({ description: 'Nombre del item o colección' })
  name: string;

  @ApiProperty({ description: 'Slug del item o colección' })
  slug: string;

  @ApiProperty({ description: 'URL de la imagen' })
  imageUrl: string;

  @ApiProperty({ required: false, description: 'Número del item (solo para items)' })
  itemNumber?: string;

  @ApiProperty({ description: 'Nombre de la colección' })
  collectionName?: string;

  @ApiProperty({ required: false, description: 'Año de la colección' })
  collectionYear?: number;

  @ApiProperty({ required: false, description: 'Total de ítems en la colección de plantilla' })
  itemsCount?: number;

  @ApiProperty({ required: false, description: 'Total de ítems en inventario para esa colección' })
  ownedItemsCount?: number;

  @ApiProperty({ required: false, description: 'Rareza' })
  rarity?: string;

  @ApiProperty({ required: false, description: 'Nombre del tipo (solo para collections)' })
  typeName?: string;

  @ApiProperty({ description: 'Condición del item' })
  condition: string;

  @ApiProperty({ required: false, description: 'Tipo de consecución en inventario' })
  acquisitionType?: string;

  @ApiProperty({ required: false, description: 'Precio pagado' })
  pricePaid?: number;

  @ApiProperty({ required: false, description: 'Precio de venta asignado en inventario (listing)' })
  askingPrice?: number;

  @ApiProperty({ required: false, description: 'Mínimo de mercado para esta entidad' })
  marketMinPrice?: number;

  @ApiProperty({ required: false, description: 'Promedio de mercado para esta entidad' })
  marketAvgPrice?: number;

  @ApiProperty({ required: false, description: 'Máximo de mercado para esta entidad' })
  marketMaxPrice?: number;

  @ApiProperty({ required: false, description: 'Valor estimado actual' })
  currentEstimatedValue?: number;

  @ApiProperty({ required: false, description: 'Valor de mercado desde plantilla (item/itemVersion)' })
  templateMarketValue?: number;

  @ApiProperty({ required: false, description: 'Valor de inventario del registro listado' })
  inventoryValue?: number;

  @ApiProperty({ required: false, description: 'Completitud de la colección (0-100)' })
  collectionCompletion?: number;

  @ApiProperty({ required: false, description: 'Valor de mercado agregado de la colección' })
  collectionMarketValue?: number;

  @ApiProperty({ required: false, description: 'Valor agregado de inventario para la colección' })
  collectionInventoryValue?: number;

  @ApiProperty({ description: 'Moneda' })
  currency: string;

  @ApiProperty({ required: false, description: 'Apodo personalizado' })
  nickname?: string;

  @ApiProperty({ required: false, description: 'Ubicación física' })
  location?: string;

  @ApiProperty({ required: false, description: 'Referencia de almacenamiento' })
  storageReference?: string;

  @ApiProperty({ required: false, description: 'Distancia aproximada al viewer, en kilómetros' })
  distanceKm?: number;

  @ApiProperty({ required: false, description: 'Etiqueta descriptiva de cercanía para UI' })
  distanceLabel?: string;

  @ApiProperty({ required: false, description: 'Notas del inventario' })
  notes?: string;

  @ApiProperty({ required: false, description: 'Características especiales' })
  specialCharacteristics?: string;

  @ApiProperty({ required: false, description: 'Descripción bibliográfica' })
  description?: string;

  @ApiProperty({ required: false, description: 'Editorial/Fabricante' })
  publisherName?: string;

  @ApiProperty({ required: false, description: 'Edición' })
  edition?: string;

  @ApiProperty({ required: false, description: 'Serie' })
  series?: string;

  @ApiProperty({ required: false, description: 'URL oficial' })
  officialUrl?: string;

  @ApiProperty({ required: false, description: 'Fecha de lanzamiento' })
  releaseDate?: Date;

  @ApiProperty({ required: false, description: 'Edición limitada' })
  isLimitedEdition?: boolean;

  @ApiProperty({ required: false, description: 'Tirada total' })
  totalPrintRun?: number;

  @ApiProperty({ required: false, description: 'Subset/colección interna del ítem' })
  subset?: string;

  @ApiProperty({ required: false, description: 'Es chase' })
  isChase?: boolean;

  @ApiProperty({ required: false, description: 'Es promo' })
  isPromo?: boolean;

  @ApiProperty({ required: false, description: 'Es error card/item' })
  isError?: boolean;

  @ApiProperty({ required: false, description: 'Nombre de versión (itemVersion)' })
  versionName?: string;

  @ApiProperty({ required: false, description: 'Código de versión (itemVersion)' })
  versionCode?: string;

  @ApiProperty({ required: false, description: 'Variante de color (itemVersion)' })
  colorVariant?: string;

  @ApiProperty({ required: false, description: 'Acabado (itemVersion)' })
  finish?: string;

  @ApiProperty({ required: false, description: 'Rango de serial (itemVersion)' })
  serialNumberRange?: string;

  @ApiProperty({ required: false, description: 'Detalles de autógrafo (itemVersion)' })
  autographDetails?: string;

  @ApiProperty({ required: false, description: 'Servicio de gradación (itemVersion)' })
  gradingService?: string;

  @ApiProperty({ required: false, description: 'Valor de gradación (itemVersion)' })
  gradeValue?: string;

  @ApiProperty({ description: 'Fecha de actualización' })
  updatedAt: Date;

  @ApiProperty({ description: 'Fecha de creación' })
  createdAt: Date;

  @ApiProperty({
    description: 'TRUE si el usuario necesita este item (no lo tiene con Status Active)',
  })
  needsItem: boolean;

  @ApiProperty({
    description:
      'TRUE si mutual match: item ForTrade + usuario lo necesita + dueño necesita algo del usuario',
  })
  mutualMatch: boolean;

  @ApiProperty({
    required: false,
    description: 'TRUE si es un match perfecto (ambos tienen exactamente lo que el otro necesita)',
  })
  perfectMatch?: boolean;

  @ApiProperty({ required: false, description: 'ID del CollectionTag (si aplica)' })
  collectionTagId?: string;

  @ApiProperty({ required: false, description: 'Nombre del CollectionTag (si aplica)' })
  collectionTagName?: string;

  @ApiProperty({
    required: false,
    enum: ['none', 'needs', 'mutual', 'chain'],
    description: 'Nivel de matching para el UI',
  })
  matchLevel?: 'none' | 'needs' | 'mutual' | 'chain';

  @ApiProperty({
    required: false,
    enum: ['none', 'gold', 'orange'],
    description: 'Highlight visual recomendado para la tarjeta',
  })
  highlight?: 'none' | 'gold' | 'orange';

  @ApiProperty({ required: false, description: 'TRUE si la tarjeta debe pulsar' })
  pulse?: boolean;

  @ApiProperty({
    required: false,
    enum: ['NA', 'M', 'FM'],
    description: 'Tier de matching para UI: NA (no aplica), M (match), FM (full match)',
  })
  matchTier?: 'NA' | 'M' | 'FM';

  @ApiProperty({ required: false, type: () => [TradingExchangeOptionDto] })
  exchangeOptions?: TradingExchangeOptionDto[];

  @ApiProperty({ required: false, type: () => [TradingChainCandidateDto] })
  chainCandidates?: TradingChainCandidateDto[];
}

export class TradingExchangeOptionDto {
  @ApiProperty({ enum: ['collection', 'item', 'itemVersion'] })
  type: 'collection' | 'item' | 'itemVersion';

  @ApiProperty({ description: 'ID del registro de inventario del usuario (UserCollection/UserItem/UserItemVersion)' })
  userItemId: string;

  @ApiProperty({ description: 'ID de la entidad base (CollectionId/ItemId/ItemVersionId)' })
  entityId: string;

  @ApiProperty({ description: 'Nombre de la entidad' })
  name: string;

  @ApiProperty({ description: 'URL de imagen' })
  imageUrl: string;

  @ApiProperty({ required: false, description: 'ID de la colección a la que pertenece la opción' })
  collectionId?: string;

  @ApiProperty({ required: false, description: 'Nombre de la colección' })
  collectionName?: string;

  @ApiProperty({ required: false, description: 'Número del item' })
  itemNumber?: string;

  @ApiProperty({ required: false, description: 'Rareza' })
  rarity?: string;

  @ApiProperty({ required: false, description: 'Condición del registro de inventario ofrecible' })
  condition?: string;

  @ApiProperty({ required: false, description: 'Valor estimado del registro de inventario ofrecible' })
  inventoryValue?: number;

  @ApiProperty({ required: false, description: 'Moneda del registro de inventario ofrecible' })
  currency?: string;
}

export class TradingChainCandidateDto {
  @ApiProperty({ description: 'ID del listing intermediario en la cadena' })
  viaListingId: string;

  @ApiProperty({ description: 'UserId del dueño intermediario' })
  viaOwnerId: string;

  @ApiProperty({ enum: ['collection', 'item', 'itemVersion'] })
  viaType: 'collection' | 'item' | 'itemVersion';

  @ApiProperty({ description: 'ID de la entidad intermediaria' })
  viaEntityId: string;

  @ApiProperty({ description: 'UserItemId que el usuario ofrece al intermediario' })
  offerUserItemId: string;
}

export class TradingStatsDto {
  @ApiProperty({ description: 'Total de items en trading' })
  totalItems: number;

  @ApiProperty({ description: 'Cantidad de items que el usuario necesita' })
  needsItemCount: number;

  @ApiProperty({ description: 'Cantidad de mutual matches' })
  mutualMatchCount: number;

  @ApiProperty({ description: 'Cantidad de perfect matches' })
  perfectMatchCount: number;

  @ApiProperty({ description: 'Items en venta' })
  forSaleCount: number;

  @ApiProperty({ description: 'Items para intercambio' })
  forTradeCount: number;

  @ApiProperty({ description: 'Items en subasta' })
  forAuctionCount: number;
}

export class TradingResponseDto {
  @ApiProperty({ type: [TradingItemDto] })
  items: TradingItemDto[];

  @ApiProperty({ description: 'Total de items (para paginación)' })
  total: number;

  @ApiProperty({ required: false, type: TradingStatsDto })
  stats?: TradingStatsDto;
}
