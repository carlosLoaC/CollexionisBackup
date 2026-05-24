/* eslint-env node */

/**
 * Monetization SystemSettings seeder.
 *
 * Every value that drives a business decision (fees, plan quotas, token
 * costs, ad pacing, match-forcing cadence) lives in SystemSetting and
 * is mutable at runtime. Code only reads these — never hardcodes them.
 *
 * Categories seeded:
 *   monetization  — currency, spreads, wallet limits
 *   tokens        — price table, plan allowances, bundles, rollover
 *   plans         — catalog (free / pioneer / pioneer_pro / elite / publisher)
 *   ads           — placements, ad-load caps, auction type, frequency cap
 *   vitrina       — match-forcing cadence, card layout, badge priority
 *   retention     — daily token micro-grants, streak bonuses
 *
 * Usage:
 *   SETTINGS_ENV_FILE=services/domains/trading/.env.dev \
 *     node scripts/monetization-seed-system-settings.mjs
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const process = globalThis.process;
const console = globalThis.console;

const ROOT = process.cwd();
const DEFAULT_ENV_FILE = path.join(ROOT, 'services', 'domains', 'trading', '.env.dev');

function parseEnvValue(filePath, keys) {
  if (!existsSync(filePath)) return null;
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const key of keys) {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      if (!line.startsWith(`${key}=`)) continue;
      return line.slice(key.length + 1).trim();
    }
  }
  return null;
}

function createPrismaClient() {
  const envFile = process.env.SETTINGS_ENV_FILE || DEFAULT_ENV_FILE;
  const connectionString =
    process.env.DATABASE_URL_SESSION
    || process.env.DATABASE_URL_TRANSACTION
    || process.env.DATABASE_URL
    || parseEnvValue(envFile, ['DATABASE_URL_SESSION', 'DATABASE_URL_TRANSACTION', 'DATABASE_URL']);

  if (!connectionString) {
    throw new Error('DATABASE_URL not found. Set SETTINGS_ENV_FILE or env var.');
  }
  const adapter = new PrismaPg(new Pool({ connectionString }));
  return new PrismaClient({ adapter });
}

const prisma = createPrismaClient();

const j = (o) => JSON.stringify(o);

const SETTINGS = [
  // --------------------------------------------------------------------
  // MONETIZATION — currency, wallet, commissions
  // --------------------------------------------------------------------
  {
    key: 'monetization.currency',
    value: 'COP',
    category: 'monetization',
    description: 'ISO currency for wallet balances and pricing in Colombia beta.',
  },
  {
    key: 'monetization.credit_to_cop_ratio',
    value: '1.0',
    category: 'monetization',
    description: '1 credit = N COP. Stored as decimal string. Keep at 1.0 to avoid confusion in UI.',
  },
  {
    key: 'monetization.platform_fee_bps_by_plan',
    value: j({ free: 600, pioneer: 400, pioneer_pro: 300, elite: 200, publisher: 0 }),
    category: 'monetization',
    description: 'Seller-side trade commission in basis points (100 = 1%). Charged in credits at trade completion.',
  },
  {
    key: 'monetization.wallet_topup_spread_bps',
    value: '800',
    category: 'monetization',
    description: 'Spread charged on PSE/Nequi top-ups to cover gateway fees (800 = 8%).',
  },
  {
    key: 'monetization.wallet_min_topup_cop',
    value: '5000',
    category: 'monetization',
    description: 'Minimum top-up amount in COP. PSE fees make smaller top-ups unprofitable.',
  },
  {
    key: 'monetization.wallet_max_balance_cop',
    value: '5000000',
    category: 'monetization',
    description: 'Maximum wallet balance in COP. Anti money-laundering safeguard.',
  },
  {
    key: 'monetization.gateway.primary',
    value: 'wompi',
    category: 'monetization',
    description: 'Active payment gateway: wompi | mercadopago | stripe.',
  },
  {
    key: 'monetization.gateway.wompi.environment',
    value: 'sandbox',
    category: 'monetization',
    description: 'Wompi environment: sandbox | production.',
  },
  {
    key: 'billing.subscription_price_cop',
    value: j({ PLUS: 20000, PRO: 40000 }),
    category: 'monetization',
    description: 'Checkout monthly subscription prices in COP (runtime-mutable). Annual checkout multiplies by 12.',
  },

  // --------------------------------------------------------------------
  // TOKENS — algorithmic advisor/agent economy (NOT AI cost-based).
  // Source of truth for the formula: services/domains/billing/policies/
  //   token-pricing.v2.json. These SystemSettings are the runtime-mutable
  //   knobs that mirror the policy so ops can hot-tune without redeploy.
  // --------------------------------------------------------------------
  {
    key: 'tokens.policy_version',
    value: '2.0.0',
    category: 'tokens',
    description: 'Active token-pricing policy version. Must match the policy JSON shipped in services/domains/billing/policies/.',
  },
  {
    key: 'tokens.ai_token_value_usd',
    value: '0.005',
    category: 'tokens',
    description: '1 AIToken = USD 0.005 accounting value. Drives translation between token counts and the scarcity formula in USD.',
  },
  {
    key: 'tokens.price_table',
    value: j({
      // Floor prices in tokens (shown in UI before per-item scarcity preview
      // resolves). The real charge is computed by computeTokenCost(): floor
      // applies only for items without rarity/market data.
      advisor_watch_monthly: 2,
      agent_watch_monthly: 6,
      auto_pricing_suggest: 1,
      bulk_wishlist_snapshot: 2,
    }),
    category: 'tokens',
    description: 'Floor tokens per operation. advisor_watch_monthly/agent_watch_monthly are minimums; the scarcity+marketValue formula can raise (and the marketValueCap can lower) the actual charge.',
  },
  {
    key: 'tokens.market_value_cap',
    value: j({ advisor_pct: 0.08, agent_pct: 0.25 }),
    category: 'tokens',
    description: 'Justicia clause: advisor charge ≤ 8% of item market value, agent ≤ 25%. Mirrors token-pricing.v2.json::multipliers.marketValueCap.',
  },
  {
    key: 'tokens.action_intensity',
    value: j({ advisor: 1.0, agent: 3.0 }),
    category: 'tokens',
    description: 'Multiplier reflecting matching workload per action. Agent runs ~3× more comparisons than advisor.',
  },
  {
    key: 'tokens.plan_monthly_allowance',
    value: j({
      // FREE without pioneer achievement: 0.
      // PIONEER achievement is now one-time grant (2000) and no monthly top-up.
      // PLUS/PRO are pure subscription grants.
      free: 0,
      pioneer_achievement: 0,
      plus: 500,
      pro: 1500,
      publisher: 5000,
    }),
    category: 'tokens',
    description: 'Tokens granted at the start of each billing cycle per plan/achievement. Pioneer has no monthly top-up in v2.0.0.',
  },
  {
    key: 'tokens.welcome_grant_on_join',
    value: '15',
    category: 'tokens',
    description: 'One-time welcome grant for any new user.',
  },
  {
    key: 'tokens.pioneer_grant_on_join',
    value: '2000',
    category: 'tokens',
    description: 'One-time pioneer vitalicio grant.',
  },
  {
    key: 'tokens.pioneer_bundle_discount_pct',
    value: '0.5',
    category: 'tokens',
    description: 'Permanent pioneer discount over bundle prices (0.5 = 50%).',
  },
  {
    key: 'tokens.bundle_catalog_v2',
    value: j([
      { code: 'BUNDLE_STARTER', name: 'Starter', tokens: 50, price_cop: 2000 },
      { code: 'BUNDLE_STANDARD', name: 'Estandar', tokens: 150, price_cop: 5000 },
      { code: 'BUNDLE_PLUS', name: 'Plus', tokens: 500, price_cop: 14000 },
      { code: 'BUNDLE_MEGA', name: 'Mega', tokens: 1500, price_cop: 35000 },
      { code: 'BUNDLE_WHALE', name: 'Ballena', tokens: 5000, price_cop: 100000 },
    ]),
    category: 'tokens',
    description: 'Canonical token bundles (v2.0.0).',
  },
  {
    key: 'marketplace.commission_rate',
    value: '0.08',
    category: 'monetization',
    description: 'Marketplace commission in token-equivalent terms (8% of agreed sale amount).',
  },
  {
    key: 'marketplace.commission_floor_tokens',
    value: '1',
    category: 'monetization',
    description: 'Minimum tokens charged as marketplace commission per completed sale.',
  },
  {
    key: 'marketplace.commission_ceiling_tokens',
    value: '50',
    category: 'monetization',
    description: 'Maximum tokens charged as marketplace commission per completed sale.',
  },
  {
    key: 'marketplace.publication_fee_schedule',
    value: j([
      { maxPriceCop: 1000, tokens: 1 },
      { maxPriceCop: 5000, tokens: 2 },
      { maxPriceCop: 20000, tokens: 3 },
      { maxPriceCop: null, tokens: 5 },
    ]),
    category: 'monetization',
    description: 'Token fee schedule to publish ForSale/ForAuction listings.',
  },
  {
    key: 'tokens.max_rollover_months',
    value: '2',
    category: 'tokens',
    description: 'Unused tokens expire after this many billing cycles. Anti-hoarding.',
  },
  {
    key: 'tokens.bundle_catalog',
    value: j([
      { sku: 'starter', tokens: 50, price_cop: 2000 },
      { sku: 'standard', tokens: 150, price_cop: 5000 },
      { sku: 'plus', tokens: 500, price_cop: 14000 },
      { sku: 'mega', tokens: 1500, price_cop: 35000 },
      { sku: 'whale', tokens: 5000, price_cop: 100000 },
    ]),
    category: 'tokens',
    description: 'One-shot token packs (v2.0.0). Priced to incentivize larger purchases with capped 50% max discount.',
  },
  {
    key: 'tokens.monthly_debit_strategy',
    value: 'on_activation_prorated',
    category: 'tokens',
    description: 'When to debit watch tokens: on_activation_prorated | monthly_renewal | on_demand.',
  },

  // --------------------------------------------------------------------
  // PLANS — subscription catalog
  // --------------------------------------------------------------------
  {
    key: 'plans.catalog',
    value: j([
      {
        id: 'free',
        price_cop: 0,
        tokens_month: 20,
        credits_seed: 0,
        fee_bps: 600,
        boosts_month: 0,
        max_agent_items: 1,
        max_advisor_items: 4,
        features: ['basic_vitrina'],
      },
      {
        id: 'pioneer',
        price_cop: 9900,
        tokens_month: 80,
        credits_seed: 3000,
        fee_bps: 400,
        boosts_month: 1,
        max_agent_items: 5,
        max_advisor_items: 16,
        features: ['pioneer_badge', 'advisor_basic'],
        pioneer_lifetime: true,
      },
      {
        id: 'pioneer_pro',
        price_cop: 24900,
        tokens_month: 250,
        credits_seed: 10000,
        fee_bps: 300,
        boosts_month: 4,
        max_agent_items: 16,
        max_advisor_items: 50,
        features: ['pioneer_badge', 'advisor_basic', 'agent_weekly_scan'],
      },
      {
        id: 'elite',
        price_cop: 59900,
        tokens_month: 700,
        credits_seed: 25000,
        fee_bps: 200,
        boosts_month: 12,
        max_agent_items: 46,
        max_advisor_items: 140,
        features: ['verified_badge', 'agent_daily_scan', 'priority_match'],
      },
      {
        id: 'publisher',
        price_cop: 1500000,
        tokens_month: 5000,
        credits_seed: 500000,
        fee_bps: 0,
        boosts_month: 50,
        max_agent_items: 500,
        max_advisor_items: 2000,
        features: ['sponsored_placement', 'publisher_verified', 'publisher_analytics'],
        b2b: true,
      },
    ]),
    category: 'plans',
    description: 'Authoritative plan catalog. All billing/limit checks read from here.',
  },
  {
    key: 'plans.pioneer_window_days',
    value: '60',
    category: 'plans',
    description: 'Pioneer lifetime plan is only sellable during this window from launch. After that it is read-only (grandfathered).',
  },
  {
    key: 'plans.default_plan_id',
    value: 'free',
    category: 'plans',
    description: 'Plan assigned to new users on signup.',
  },

  // --------------------------------------------------------------------
  // ADS — own-inventory sponsored auction (NOT OpenRTB external)
  // --------------------------------------------------------------------
  {
    key: 'ads.placements',
    value: j(['MOBILE_HOME_FEED', 'VITRINA_SEARCH_RESULTS', 'VITRINA_DETAIL_SIDEBAR']),
    category: 'ads',
    description: 'Placements eligible to receive sponsored cards.',
  },
  {
    key: 'ads.max_ad_load_by_placement',
    value: j({
      MOBILE_HOME_FEED: 0.12,
      VITRINA_SEARCH_RESULTS: 0.18,
      VITRINA_DETAIL_SIDEBAR: 0.25,
    }),
    category: 'ads',
    description: 'Maximum fraction of cards that can be sponsored per placement. 0.12 = 1 ad per ~8 cards.',
  },
  {
    key: 'ads.min_bid_credits_per_impression',
    value: '1',
    category: 'ads',
    description: 'Floor price in credits per served impression.',
  },
  {
    key: 'ads.auction_type',
    value: 'second_price',
    category: 'ads',
    description: 'Auction mechanism: second_price (Vickrey) | first_price.',
  },
  {
    key: 'ads.frequency_cap_per_user_per_hour',
    value: '8',
    category: 'ads',
    description: 'Max sponsored impressions shown to one user in a rolling hour.',
  },
  {
    key: 'ads.relevance_weights',
    value: j({
      keyword_overlap: 0.5,
      collection_match: 0.3,
      geo_proximity: 0.1,
      recency: 0.1,
    }),
    category: 'ads',
    description: 'Weights used to score candidate campaigns before the bid tiebreak.',
  },
  {
    key: 'ads.seed_creatives_by_placement',
    value: j({
      MOBILE_HOME_FEED: [
        {
          campaignId: 'seed-co-pioneer-001',
          title: 'Sé Pionero Collexionis',
          body: 'Únete al beta cerrado y asegura tu insignia fundadora.',
          imageUrl: null,
          ctaLabel: 'Conocer más',
          ctaUrl: 'collexionis://pioneer',
        },
        {
          campaignId: 'seed-co-panini-001',
          title: 'Mundial 2026: arma tu álbum Panini',
          body: 'Intercambia stickers con coleccionistas verificados.',
          imageUrl: null,
          ctaLabel: 'Explorar',
          ctaUrl: 'collexionis://vitrina?tag=panini',
        },
      ],
      VITRINA_SEARCH_RESULTS: [
        {
          campaignId: 'seed-co-vitrina-001',
          title: 'Vitrina verificada',
          body: 'Intercambios seguros, reputación medida, sin sorpresas.',
          imageUrl: null,
          ctaLabel: 'Ver más',
          ctaUrl: 'collexionis://vitrina',
        },
      ],
      VITRINA_DETAIL_SIDEBAR: [],
    }),
    category: 'ads',
    description: 'House-ads seed creatives served per placement until AdCampaign table exists (Batch 2b). Rotated round-robin by feed service.',
  },

  // --------------------------------------------------------------------
  // VITRINA — match-forcing cadence & card layout
  // --------------------------------------------------------------------
  {
    key: 'vitrina.match_forcing',
    value: j({
      full_match_every_n: 8,
      partial_match_every_n: 4,
      max_non_match_streak: 10,
      discovery_ratio: 0.67,
      sponsored_ratio: 0.08,
    }),
    category: 'vitrina',
    description: 'Forced injection cadence. At least one full match every 8 cards; partial every 4; never let a non-match streak exceed 10.',
  },
  {
    key: 'vitrina.card_layout',
    value: 'card_as_action',
    category: 'vitrina',
    description: 'card_as_action (whole card tappable, confirms via modal) | explicit_button (navigates to detail, button for action).',
  },
  {
    key: 'vitrina.hero_badge_priority',
    value: j(['full_match', 'rare', 'verified', 'trending', 'nearby']),
    category: 'vitrina',
    description: 'Order in which badges compete for the hero slot on each card (first match wins).',
  },
  {
    key: 'vitrina.card_info_fields',
    value: j([
      'image',
      'badge_hero',
      'title',
      'collection_year',
      'price_or_state',
      'owner_avatar',
      'owner_reputation',
      'distance',
      'action_icon',
      'age',
    ]),
    category: 'vitrina',
    description: 'Ordered list of info fields rendered on PublicShowcaseCard.',
  },

  // --------------------------------------------------------------------
  // RETENTION — streak & daily micro-grants
  // --------------------------------------------------------------------
  {
    key: 'retention.daily_token_grant',
    value: '2',
    category: 'retention',
    description: 'Tokens granted per daily active session. Counts against monthly allowance if already credited.',
  },
  {
    key: 'retention.streak_bonus_7d',
    value: '10',
    category: 'retention',
    description: 'Bonus tokens on 7 consecutive daily logins.',
  },
  {
    key: 'retention.streak_bonus_30d',
    value: '50',
    category: 'retention',
    description: 'Bonus tokens on 30 consecutive daily logins.',
  },
];

async function main() {
  const updatedBy = process.env.SETTINGS_UPDATED_BY || 'system:monetization-seed';

  let created = 0;
  let updated = 0;
  for (const setting of SETTINGS) {
    const existing = await prisma.systemSetting.findUnique({ where: { key: setting.key } });
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: {
        value: setting.value,
        category: setting.category,
        description: setting.description,
        updatedBy,
      },
      create: {
        key: setting.key,
        value: setting.value,
        category: setting.category,
        description: setting.description,
        updatedBy,
      },
    });
    if (existing) updated += 1; else created += 1;
  }

  console.log(`[monetization-seed] created=${created} updated=${updated} total=${SETTINGS.length}`);
  for (const s of SETTINGS) console.log(`- ${s.key}`);
}

main()
  .catch((error) => {
    console.error('Failed to seed monetization settings:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
