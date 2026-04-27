// WIKI Module Enums
// Note: Rarity enum is imported from rarity.enum.ts (shared across all modules)

export enum SuggestionStatus {
  PENDING = 'PENDING',
  SIMILARITY_CHECK = 'SIMILARITY_CHECK',
  PUBLISHER_REVIEW = 'PUBLISHER_REVIEW',
  COMMUNITY_VOTING = 'COMMUNITY_VOTING',
  SYSTEM_REVIEW = 'SYSTEM_REVIEW',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  MERGED = 'MERGED',
}

export enum MetadataType {
  TRADING_CARDS = 'TRADING_CARDS',
  COINS = 'COINS',
  STAMPS = 'STAMPS',
  BOOKS = 'BOOKS',
  COMICS = 'COMICS',
  FIGURES = 'FIGURES',
  TOYS = 'TOYS',
  VINYL_RECORDS = 'VINYL_RECORDS',
  VIDEO_GAMES = 'VIDEO_GAMES',
  MEMORABILIA = 'MEMORABILIA',
  ART = 'ART',
  ANTIQUES = 'ANTIQUES',
  OTHER = 'OTHER',
}

export enum ContainerType {
  ALBUM = 'ALBUM',
  BINDER = 'BINDER',
  BOX = 'BOX',
  CASE = 'CASE',
  FOLDER = 'FOLDER',
  FRAME = 'FRAME',
  NONE = 'NONE',
}

export enum NumberingType {
  NUMBERED = 'NUMBERED',
  ALPHANUMERIC = 'ALPHANUMERIC',
  NONE = 'NONE',
  CUSTOM = 'CUSTOM',
}
