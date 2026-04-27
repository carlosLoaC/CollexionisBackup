export type SocialEventPriority = 'P0' | 'P1' | 'P2' | 'P3';

export type SocialEventDomain =
  | 'trading'
  | 'wiki'
  | 'inventory'
  | 'governance'
  | 'market'
  | 'system';

export type SocialEventType =
  | 'market.first_sale_recorded'
  | 'market.ath_price'
  | 'market.atl_price'
  | 'market.price_spike'
  | 'catalog.new_variant_validated'
  | 'catalog.rarity_reclassified'
  | 'community.first_copy_found'
  | 'community.holders_milestone'
  | 'trading.first_trade_completed'
  | 'trading.trade_volume_milestone'
  | 'governance.wiki_entity_approved'
  | 'governance.metadata_corrected';

export interface SocialEventEnvelope {
  eventId: string;
  eventType: SocialEventType;
  sourceDomain: SocialEventDomain;
  entityType: 'item' | 'itemVersion' | 'collection' | 'publisher' | 'collectionTag' | 'trade' | 'system';
  entityId: string;
  occurredAt: string;
  priority: SocialEventPriority;
  confidenceScore: number;
  dedupeKey: string;
  payload: Record<string, unknown>;
}

export interface SocialEventPostGenerationResult {
  postId: string;
  systemPostId: string;
  publishedAt: string;
  targetSummary: {
    mode: 'global' | 'targeted';
    targetActorId?: string;
  };
  rankingSeedScore: number;
}

// Dummy export to keep this file as a concrete module in JS output.
export const __social_event_contract_marker = true;
