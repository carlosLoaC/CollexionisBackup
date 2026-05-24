import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { SettingsService } from '../settings/settings.service';
import type {
  EconomyAchievementCode,
  EconomyPlan,
  EconomyPlanTier,
  EconomyTokenLedgerReason,
  Prisma,
} from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';
import {
  type PricingBreakdown,
  type ScarcityInputs,
  computeTokenCost,
} from './scarcity-calculator';
import {
  computeRefundTokens,
  getTokenPricingPolicy,
} from './token-pricing.policy';

export interface RecordConsumptionInput {
  authUserId: string;
  operation: string;
  reason: Extract<
    EconomyTokenLedgerReason,
    | 'CONSUMPTION_ADVISOR_MATCH'
    | 'CONSUMPTION_AGENT_MATCH'
    | 'CONSUMPTION_MARKETPLACE_LIST'
    | 'CONSUMPTION_MARKETPLACE_COMMISSION'
    | 'CONSUMPTION_TOKEN_TRANSFER_SENT'
  >;
  scarcity: ScarcityInputs;
  metadata?: Record<string, unknown>;
}

export interface GrantTokensInput {
  authUserId: string;
  tokens: number;
  reason: Extract<
    EconomyTokenLedgerReason,
    | 'GRANT_MONTHLY'
    | 'GRANT_ACHIEVEMENT'
    | 'GRANT_ONBOARDING'
    | 'GRANT_WELCOME'
    | 'GRANT_PIONEER_VITALICIO'
    | 'GRANT_BUNDLE_PURCHASE'
    | 'GRANT_TOKEN_TRANSFER_RECEIVED'
    | 'ADJUSTMENT_MANUAL'
  >;
  operation: string;
  metadata?: Record<string, unknown>;
}

export interface RecordRefundInput {
  authUserId: string;
  originalLedgerId: string;
  /** Force a 100% refund (platform-initiated cancellation, fraud, etc.). */
  forceFull?: boolean;
  /** Free-form reason recorded for audit. */
  refundReason: string;
  metadata?: Record<string, unknown>;
}

export interface RecordRefundResult {
  ledgerId: string;
  balanceAfter: number;
  tokensRefunded: number;
  tier: string;
  refundPctApplied: number;
  alreadyRefunded: boolean;
}

@Injectable()
export class EconomyService {
  private readonly logger = new Logger(EconomyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  getPolicy() {
    return getTokenPricingPolicy();
  }

  /**
   * Pure read: computes a pricing breakdown without persisting anything.
   * Safe to expose to the mobile/web clients for "preview cost" UX.
   */
  previewCost(scarcity: ScarcityInputs): PricingBreakdown {
    return computeTokenCost(scarcity, getTokenPricingPolicy());
  }

  async listPlans(): Promise<EconomyPlan[]> {
    return this.prisma.economyPlan.findMany({
      where: { IsActive: true },
      orderBy: { Tier: 'asc' },
    });
  }

  async getLedger(authUserId: string, limit = 50) {
    return this.prisma.economyTokenLedger.findMany({
      where: { AuthUserId: authUserId },
      orderBy: { CreatedAt: 'desc' },
      take: Math.min(Math.max(1, limit), 200),
    });
  }

  async getBalance(authUserId: string): Promise<number> {
    const latest = await this.prisma.economyTokenLedger.findFirst({

      orderBy: { CreatedAt: 'desc' },
      select: { BalanceAfter: true },
    });
    return latest?.BalanceAfter ?? 0;
  }

  /**
   * Records a token consumption with full auditable breakdown. Uses a
   * transaction so the balance read + ledger insert cannot race.
   */
  async recordConsumption(input: RecordConsumptionInput): Promise<{
    ledgerId: string;
    balanceAfter: number;
    breakdown: PricingBreakdown;
  }> {
    const policy = getTokenPricingPolicy();
    const breakdown = computeTokenCost(input.scarcity, policy);
    const tokensDelta = -Math.abs(breakdown.aiTokensConsumed);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const latest = await tx.economyTokenLedger.findFirst({
          where: { AuthUserId: input.authUserId },
          orderBy: { CreatedAt: 'desc' },
          select: { BalanceAfter: true },
        });
        const balanceBefore = latest?.BalanceAfter ?? 0;
        const balanceAfter = balanceBefore + tokensDelta;

        const row = await tx.economyTokenLedger.create({
          data: {
            AuthUserId: input.authUserId,
            Delta: tokensDelta,
            BalanceAfter: balanceAfter,
            Reason: input.reason,
            Operation: input.operation,
            BaseCostUsd: breakdown.baseCostUsd as unknown as Prisma.Decimal,
            FinalCostUsd: breakdown.finalCostUsd as unknown as Prisma.Decimal,
            RarityScore: breakdown.rarityScore,
            RarityFactor: breakdown.rarityFactor,
            SupplyRatio: breakdown.supplyRatio,
            VisibilityRatio: breakdown.visibilityRatio,
            MarketValueUsd: breakdown.marketValueUsd as unknown as Prisma.Decimal | null,
            MarketValueCapUsd: breakdown.marketValueCapUsd as unknown as Prisma.Decimal | null,
            ScarcityMultiplier: breakdown.scarcityMultiplier,
            ActionIntensityMultiplier: breakdown.actionIntensityMultiplier,
            MarketFrictionMultiplier: breakdown.marketFrictionMultiplier,
            MarginMultiplier: breakdown.marginMultiplier,
            FloorTokensApplied: breakdown.floorTokensApplied,
            ActionType: breakdown.actionType,
            PricingVersion: breakdown.pricingVersion,
            Metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
          },
          select: { Id: true, BalanceAfter: true },
        });

        return { ledgerId: row.Id, balanceAfter: row.BalanceAfter, breakdown };
      });
    } catch (err) {
      this.logger.error(
        `recordConsumption failed for user=${input.authUserId} op=${input.operation}`,
        err as Error,
      );
      throw new InternalServerErrorException('Failed to record token consumption');
    }
  }

  /**
   * Refunds tokens for a previously recorded consumption. Idempotent per
   * OriginalLedgerId: a second call returns the existing credit row.
   */
  async recordRefund(input: RecordRefundInput): Promise<RecordRefundResult> {
    const policy = getTokenPricingPolicy();

    const original = await this.prisma.economyTokenLedger.findUnique({
      where: { Id: input.originalLedgerId },
      select: {
        Id: true,
        AuthUserId: true,
        Delta: true,
        Reason: true,
        Operation: true,
        ActionType: true,
        CreatedAt: true,
        PricingVersion: true,
      },
    });
    if (!original) {
      throw new NotFoundException(`Original ledger entry ${input.originalLedgerId} not found`);
    }
    if (original.AuthUserId !== input.authUserId) {
      throw new BadRequestException('Ledger entry does not belong to this user');
    }
    if (original.Delta >= 0) {
      throw new BadRequestException('Cannot refund a non-consumption ledger entry');
    }

    const existing = await this.prisma.economyTokenLedger.findFirst({
      where: { OriginalLedgerId: original.Id },
      select: { Id: true, Delta: true, BalanceAfter: true, RefundPolicyApplied: true, RefundPct: true },
    });
    if (existing) {
      const tier = existing.RefundPolicyApplied ?? 'expired_cycle';
      return {
        ledgerId: existing.Id,
        balanceAfter: existing.BalanceAfter,
        tokensRefunded: existing.Delta,
        tier,
        refundPctApplied: existing.RefundPct ?? 0,
        alreadyRefunded: true,
      };
    }

    const originalTokensCharged = Math.abs(original.Delta);
    const elapsedHours = (Date.now() - original.CreatedAt.getTime()) / 3_600_000;
    const refund = computeRefundTokens(originalTokensCharged, elapsedHours, input.forceFull === true, policy);

    if (refund.tokensRefunded <= 0) {
      throw new ConflictException(
        `Refund window expired: tier=${refund.tier.label} pct=${refund.refundPctApplied}`,
      );
    }

    const creditReason: EconomyTokenLedgerReason =
      original.Reason === 'CONSUMPTION_ADVISOR_MATCH'
        ? 'CREDIT_REFUND_ADVISOR'
        : original.Reason === 'CONSUMPTION_AGENT_MATCH'
          ? 'CREDIT_REFUND_AGENT'
          : 'ADJUSTMENT_MANUAL';

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Re-check inside the transaction to defend against concurrent refund attempts.
        const dup = await tx.economyTokenLedger.findFirst({
          where: { OriginalLedgerId: original.Id },
          select: { Id: true, Delta: true, BalanceAfter: true, RefundPolicyApplied: true, RefundPct: true },
        });
        if (dup) {
          const tier = dup.RefundPolicyApplied ?? 'expired_cycle';
          return {
            ledgerId: dup.Id,
            balanceAfter: dup.BalanceAfter,
            tokensRefunded: dup.Delta,
            tier,
            refundPctApplied: dup.RefundPct ?? 0,
            alreadyRefunded: true,
          };
        }

        const latest = await tx.economyTokenLedger.findFirst({
          where: { AuthUserId: input.authUserId },
          orderBy: { CreatedAt: 'desc' },
          select: { BalanceAfter: true },
        });
        const balanceAfter = (latest?.BalanceAfter ?? 0) + refund.tokensRefunded;

        const row = await tx.economyTokenLedger.create({
          data: {
            AuthUserId: input.authUserId,
            Delta: refund.tokensRefunded,
            BalanceAfter: balanceAfter,
            Reason: creditReason,
            Operation: `refund.${original.Operation}`,
            ActionType: original.ActionType ?? null,
            OriginalLedgerId: original.Id,
            RefundPolicyApplied: refund.tier.label,
            RefundPct: refund.refundPctApplied,
            RefundReason: input.refundReason.slice(0, 80),
            PricingVersion: policy.version,
            Metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
          },
          select: { Id: true, BalanceAfter: true },
        });

        return {
          ledgerId: row.Id,
          balanceAfter: row.BalanceAfter,
          tokensRefunded: refund.tokensRefunded,
          tier: refund.tier.label,
          refundPctApplied: refund.refundPctApplied,
          alreadyRefunded: false,
        };
      });
    } catch (err) {
      this.logger.error(
        `recordRefund failed for user=${input.authUserId} originalLedgerId=${input.originalLedgerId}`,
        err as Error,
      );
      throw new InternalServerErrorException('Failed to record token refund');
    }
  }

  async grantTokens(input: GrantTokensInput): Promise<{ ledgerId: string; balanceAfter: number }> {
    if (!Number.isFinite(input.tokens) || input.tokens === 0) {
      throw new InternalServerErrorException('tokens must be a non-zero finite number');
    }
    const delta =
      input.reason === 'ADJUSTMENT_MANUAL'
        ? Math.trunc(input.tokens)
        : Math.abs(Math.trunc(input.tokens));

    return this.prisma.$transaction(async (tx) => {
      const latest = await tx.economyTokenLedger.findFirst({
        where: { AuthUserId: input.authUserId },
        orderBy: { CreatedAt: 'desc' },
        select: { BalanceAfter: true },
      });
      const balanceBefore = latest?.BalanceAfter ?? 0;
      const balanceAfter = balanceBefore + delta;
      const row = await tx.economyTokenLedger.create({
        data: {
          AuthUserId: input.authUserId,
          Delta: delta,
          BalanceAfter: balanceAfter,
          Reason: input.reason,
          Operation: input.operation,
          PricingVersion: getTokenPricingPolicy().version,
          Metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
        },
        select: { Id: true, BalanceAfter: true },
      });
      return { ledgerId: row.Id, balanceAfter: row.BalanceAfter };
    });
  }

  /**
   * Records an achievement unlock idempotently. During beta `tokensGranted`
   * is stored but the ledger entry is intentionally deferred — it will be
   * paid out retroactively once the economy is open. Pass
   * `grantNow=true` to also produce a ledger entry immediately.
   */
  async creditAchievement(params: {
    authUserId: string;
    code: EconomyAchievementCode;
    points?: number;
    tokensGranted?: number;
    grantNow?: boolean;
    metadata?: Record<string, unknown>;
  }): Promise<{ unlockId: string; alreadyUnlocked: boolean; ledgerId: string | null }> {
    const existing = await this.prisma.economyAchievementUnlock.findUnique({
      where: { AuthUserId_Code: { AuthUserId: params.authUserId, Code: params.code } },
      select: { Id: true },
    });
    if (existing) {
      return { unlockId: existing.Id, alreadyUnlocked: true, ledgerId: null };
    }

    const unlock = await this.prisma.economyAchievementUnlock.create({
      data: {
        AuthUserId: params.authUserId,
        Code: params.code,
        Points: params.points ?? 0,
        TokensGranted: params.tokensGranted ?? null,
        Metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
      },
      select: { Id: true },
    });

    let ledgerId: string | null = null;
    if (params.grantNow && params.tokensGranted && params.tokensGranted > 0) {
      const entry = await this.grantTokens({
        authUserId: params.authUserId,
        tokens: params.tokensGranted,
        reason: 'GRANT_ACHIEVEMENT',
        operation: `achievement.${params.code}`,
        metadata: { unlockId: unlock.Id },
      });
      ledgerId = entry.ledgerId;
    }

    return { unlockId: unlock.Id, alreadyUnlocked: false, ledgerId };
  }

  async getPlanByTier(tier: EconomyPlanTier): Promise<EconomyPlan> {
    const plan = await this.prisma.economyPlan.findUnique({ where: { Tier: tier } });
    if (!plan) throw new NotFoundException(`Plan tier=${tier} not found`);
    return plan;
  }

  // ---------------------------------------------------------------------------
  // WELCOME GRANT — 15 créditos al registrarse cualquier usuario.
  // Idempotente: no emite si ya se emitió previamente (welcomeGrantIssued=true).
  // ---------------------------------------------------------------------------
  async provisionWelcomeGrant(authUserId: string): Promise<{
    ledgerId: string | null;
    tokensIssued: number;
    alreadyIssued: boolean;
  }> {
    const actor = await this.prisma.actor.findUnique({
      where: { authUserId },
      select: { id: true, welcomeGrantIssued: true },
    });
    if (!actor) throw new NotFoundException(`Actor for authUserId=${authUserId} not found`);
    if (actor.welcomeGrantIssued) {
      return { ledgerId: null, tokensIssued: 0, alreadyIssued: true };
    }

    const policy = getTokenPricingPolicy();
    const tokensToIssue = policy.entitlements['FREE'].aiTokensGrantOnJoin;

    const result = await this.prisma.$transaction(async (tx) => {
      const latest = await tx.economyTokenLedger.findFirst({
        where: { AuthUserId: authUserId },
        orderBy: { CreatedAt: 'desc' },
        select: { BalanceAfter: true },
      });
      const balanceBefore = latest?.BalanceAfter ?? 0;
      const balanceAfter = balanceBefore + tokensToIssue;

      const ledger = await tx.economyTokenLedger.create({
        data: {
          AuthUserId: authUserId,
          Delta: tokensToIssue,
          BalanceAfter: balanceAfter,
          Reason: 'GRANT_WELCOME',
          Operation: 'welcome.grant.onboarding',
          PricingVersion: policy.version,
          Metadata: { issuanceType: 'WELCOME_GRANT' },
        },
        select: { Id: true },
      });

      await tx.economyIssuanceAudit.create({
        data: {
          AuthUserId: authUserId,
          IssuanceType: 'WELCOME_GRANT',
          TokensIssued: tokensToIssue,
          LedgerId: ledger.Id,
          Metadata: { balanceBefore, balanceAfter },
        },
      });

      await tx.actor.update({
        where: { authUserId },
        data: { welcomeGrantIssued: true },
      });

      return { ledgerId: ledger.Id, tokensIssued: tokensToIssue };
    });

    this.logger.log(`welcome_grant issued authUserId=${authUserId} tokens=${result.tokensIssued}`);
    return { ...result, alreadyIssued: false };
  }

  // ---------------------------------------------------------------------------
  // PIONEER GRANT — 2000 créditos one-time para pioneros verificados.
  // Se llama tras verificar el achievement PIONEER. Idempotente.
  // ---------------------------------------------------------------------------
  async provisionPioneerGrant(authUserId: string): Promise<{
    ledgerId: string | null;
    tokensIssued: number;
    alreadyIssued: boolean;
  }> {
    const actor = await this.prisma.actor.findUnique({
      where: { authUserId },
      select: { id: true, pioneerGrantIssued: true },
    });
    if (!actor) throw new NotFoundException(`Actor for authUserId=${authUserId} not found`);
    if (actor.pioneerGrantIssued) {
      return { ledgerId: null, tokensIssued: 0, alreadyIssued: true };
    }

    const policy = getTokenPricingPolicy();
    const tokensToIssue = policy.entitlements['PIONEER_ACHIEVEMENT'].aiTokensGrantOnJoin;

    const result = await this.prisma.$transaction(async (tx) => {
      const latest = await tx.economyTokenLedger.findFirst({
        where: { AuthUserId: authUserId },
        orderBy: { CreatedAt: 'desc' },
        select: { BalanceAfter: true },
      });
      const balanceBefore = latest?.BalanceAfter ?? 0;
      const balanceAfter = balanceBefore + tokensToIssue;

      const ledger = await tx.economyTokenLedger.create({
        data: {
          AuthUserId: authUserId,
          Delta: tokensToIssue,
          BalanceAfter: balanceAfter,
          Reason: 'GRANT_PIONEER_VITALICIO',
          Operation: 'pioneer.grant.vitalicio',
          PricingVersion: policy.version,
          Metadata: { issuanceType: 'PIONEER_GRANT', neverExpires: true },
        },
        select: { Id: true },
      });

      await tx.economyIssuanceAudit.create({
        data: {
          AuthUserId: authUserId,
          IssuanceType: 'PIONEER_GRANT',
          TokensIssued: tokensToIssue,
          TriggerRef: 'PIONEER',
          LedgerId: ledger.Id,
          Metadata: { balanceBefore, balanceAfter, neverExpires: true },
        },
      });

      await tx.actor.update({
        where: { authUserId },
        data: { pioneerGrantIssued: true },
      });

      return { ledgerId: ledger.Id, tokensIssued: tokensToIssue };
    });

    this.logger.log(`pioneer_grant issued authUserId=${authUserId} tokens=${result.tokensIssued}`);
    return { ...result, alreadyIssued: false };
  }

  // ---------------------------------------------------------------------------
  // TOKEN TRANSFER P2P — Transferencia de créditos entre usuarios.
  // Reglas:
  //   - No se puede transferir más del balance disponible.
  //   - No se puede transferir a uno mismo.
  //   - Mínimo 1 token, máximo 500 tokens por transferencia.
  //   - Los créditos NUNCA salen de la plataforma.
  //   - Anti-abuso: el emisor debe tener collectionProgressScore > 0
  //     (evita cuentas fake recién creadas que transfieren welcome grant).
  // ---------------------------------------------------------------------------
  async transferTokens(params: {
    fromAuthUserId: string;
    toAuthUserId: string;
    amount: number;
    note?: string;
    reason?: string;
  }): Promise<{ transferId: string; senderBalance: number; receiverBalance: number }> {
    const { fromAuthUserId, toAuthUserId, amount } = params;

    if (fromAuthUserId === toAuthUserId) {
      throw new BadRequestException('No puedes transferirte créditos a ti mismo');
    }
    if (!Number.isInteger(amount) || amount < 1 || amount > 500) {
      throw new BadRequestException('Monto de transferencia: entre 1 y 500 créditos');
    }

    const [fromActor, toActor] = await Promise.all([
      this.prisma.actor.findUnique({
        where: { authUserId: fromAuthUserId },
        select: { id: true, collectionProgressScore: true },
      }),
      this.prisma.actor.findUnique({
        where: { authUserId: toAuthUserId },
        select: { id: true },
      }),
    ]);

    if (!fromActor) throw new NotFoundException('Emisor no encontrado');
    if (!toActor) throw new NotFoundException('Receptor no encontrado');

    // Anti-abuso: el emisor debe tener actividad genuina de colección.
    // Score 0 = probable cuenta nueva/fake que quiere transferir welcome grant.
    if (fromActor.collectionProgressScore <= 0) {
      throw new BadRequestException(
        'Para transferir créditos necesitas actividad previa como coleccionista (añade ítems o wishlist)',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const [senderLatest, receiverLatest] = await Promise.all([
        tx.economyTokenLedger.findFirst({
          where: { AuthUserId: fromAuthUserId },
          orderBy: { CreatedAt: 'desc' },
          select: { BalanceAfter: true },
        }),
        tx.economyTokenLedger.findFirst({
          where: { AuthUserId: toAuthUserId },
          orderBy: { CreatedAt: 'desc' },
          select: { BalanceAfter: true },
        }),
      ]);

      const senderBalance = senderLatest?.BalanceAfter ?? 0;
      if (senderBalance < amount) {
        throw new BadRequestException(`Saldo insuficiente: tienes ${senderBalance} créditos`);
      }

      const senderBalanceAfter = senderBalance - amount;
      const receiverBalance = receiverLatest?.BalanceAfter ?? 0;
      const receiverBalanceAfter = receiverBalance + amount;

      const policy = getTokenPricingPolicy();

      const [debitEntry, creditEntry] = await Promise.all([
        tx.economyTokenLedger.create({
          data: {
            AuthUserId: fromAuthUserId,
            Delta: -amount,
            BalanceAfter: senderBalanceAfter,
            Reason: 'CONSUMPTION_TOKEN_TRANSFER_SENT',
            Operation: `transfer.sent.to.${toAuthUserId}`,
            PricingVersion: policy.version,
            Metadata: { to: toAuthUserId, note: params.note ?? null },
          },
          select: { Id: true },
        }),
        tx.economyTokenLedger.create({
          data: {
            AuthUserId: toAuthUserId,
            Delta: amount,
            BalanceAfter: receiverBalanceAfter,
            Reason: 'GRANT_TOKEN_TRANSFER_RECEIVED',
            Operation: `transfer.received.from.${fromAuthUserId}`,
            PricingVersion: policy.version,
            Metadata: { from: fromAuthUserId, note: params.note ?? null },
          },
          select: { Id: true },
        }),
      ]);

      const transfer = await tx.tokenTransfer.create({
        data: {
          FromAuthUserId: fromAuthUserId,
          ToAuthUserId: toAuthUserId,
          Amount: amount,
          Reason: params.reason ?? 'gift',
          Note: params.note ?? null,
          Status: 'COMPLETED',
          DebitLedgerId: debitEntry.Id,
          CreditLedgerId: creditEntry.Id,
          SenderProgressScore: fromActor.collectionProgressScore,
        },
        select: { Id: true },
      });

      this.logger.log(
        `token_transfer from=${fromAuthUserId} to=${toAuthUserId} amount=${amount} transferId=${transfer.Id}`,
      );

      return {
        transferId: transfer.Id,
        senderBalance: senderBalanceAfter,
        receiverBalance: receiverBalanceAfter,
      };
    });
  }

  // ---------------------------------------------------------------------------
  // PUBLICATION FEE — cobro plano al publicar una venta o puja en el mercado.
  // La tarifa depende del rango de precio del ítem y se lee en tiempo real
  // desde SystemSetting `marketplace.publication_fee_schedule` (fallback:
  // tabla embebida en token-pricing.v2.json).
  //
  // Idempotente por (authUserId, userItemId, listingRef): una segunda llamada
  // con el mismo listingRef devuelve el ledger existente sin cobrar de nuevo.
  // ---------------------------------------------------------------------------
  async recordPublicationFee(params: {
    authUserId: string;
    /** Precio del ítem en COP. Si es 0 o undefined, se aplica la tarifa mínima. */
    priceCop: number;
    /** ID del UserItem o UserCollection publicado. */
    listingRef: string;
    /** Tipo de publicación: 'ForSale' | 'ForAuction' */
    listingType: 'ForSale' | 'ForAuction';
    metadata?: Record<string, unknown>;
  }): Promise<{
    ledgerId: string;
    tokensCharged: number;
    balanceAfter: number;
    alreadyCharged: boolean;
  }> {
    const operationKey = `marketplace.publication.${params.listingRef}`;

    // Idempotency check
    const existing = await this.prisma.economyTokenLedger.findFirst({
      where: {
        AuthUserId: params.authUserId,
        Operation: operationKey,
        Reason: 'CONSUMPTION_MARKETPLACE_LIST',
      },
      select: { Id: true, BalanceAfter: true, Delta: true },
    });
    if (existing) {
      return {
        ledgerId: existing.Id,
        tokensCharged: Math.abs(existing.Delta),
        balanceAfter: existing.BalanceAfter,
        alreadyCharged: true,
      };
    }

    // Read fee schedule from SystemSetting (runtime-mutable), fallback to policy JSON
    const policy = getTokenPricingPolicy();
    const defaultSchedule = policy.marketplaceCommission?.publicationFee?.schedule ?? [
      { maxPriceCop: 1000, tokens: 1 },
      { maxPriceCop: 5000, tokens: 2 },
      { maxPriceCop: 20000, tokens: 3 },
      { maxPriceCop: null, tokens: 5 },
    ];
    const schedule = await this.settings.getJson<Array<{ maxPriceCop: number | null; tokens: number }>>(
      'marketplace.publication_fee_schedule',
      defaultSchedule,
    );

    const price = Math.max(0, params.priceCop);
    const tokensCharged = schedule.reduce((fee, tier) => {
      if (tier.maxPriceCop === null || price <= tier.maxPriceCop) return fee === -1 ? tier.tokens : fee;
      return fee;
    }, -1 as number);
    const finalTokens = tokensCharged < 0 ? (schedule[schedule.length - 1]?.tokens ?? 1) : tokensCharged;

    return this.prisma.$transaction(async (tx) => {
      const latest = await tx.economyTokenLedger.findFirst({
        where: { AuthUserId: params.authUserId },
        orderBy: { CreatedAt: 'desc' },
        select: { BalanceAfter: true },
      });
      const balanceBefore = latest?.BalanceAfter ?? 0;
      if (balanceBefore < finalTokens) {
        throw new BadRequestException(
          `Saldo insuficiente: necesitas ${finalTokens} créditos para publicar, tienes ${balanceBefore}`,
        );
      }
      const balanceAfter = balanceBefore - finalTokens;
      const row = await tx.economyTokenLedger.create({
        data: {
          AuthUserId: params.authUserId,
          Delta: -finalTokens,
          BalanceAfter: balanceAfter,
          Reason: 'CONSUMPTION_MARKETPLACE_LIST',
          Operation: operationKey,
          PricingVersion: policy.version,
          Metadata: {
            listingRef: params.listingRef,
            listingType: params.listingType,
            priceCop: price,
            ...(params.metadata ?? {}),
          },
        },
        select: { Id: true, BalanceAfter: true },
      });
      this.logger.log(
        `publication_fee authUserId=${params.authUserId} tokens=${finalTokens} ref=${params.listingRef} type=${params.listingType}`,
      );
      return { ledgerId: row.Id, tokensCharged: finalTokens, balanceAfter: row.BalanceAfter, alreadyCharged: false };
    });
  }

  // ---------------------------------------------------------------------------
  // MARKETPLACE COMMISSION — cobro al vendedor cuando una venta se completa.
  // Tasa: 8% del monto acordado, floor 1 token, ceiling 50 tokens.
  // Leído desde SystemSetting con fallback al policy JSON.
  //
  // Idempotente por offerId: una segunda llamada con el mismo offerId no cobra.
  // ---------------------------------------------------------------------------
  async chargeMarketplaceCommission(params: {
    authUserId: string;
    /** Monto acordado de la venta en COP. */
    saleAmountCop: number;
    /** ID de la oferta completada. */
    offerId: string;
    metadata?: Record<string, unknown>;
  }): Promise<{
    ledgerId: string;
    tokensCharged: number;
    balanceAfter: number;
    alreadyCharged: boolean;
  }> {
    const operationKey = `marketplace.commission.${params.offerId}`;

    const existing = await this.prisma.economyTokenLedger.findFirst({
      where: {
        AuthUserId: params.authUserId,
        Operation: operationKey,
        Reason: 'CONSUMPTION_MARKETPLACE_COMMISSION',
      },
      select: { Id: true, BalanceAfter: true, Delta: true },
    });
    if (existing) {
      return {
        ledgerId: existing.Id,
        tokensCharged: Math.abs(existing.Delta),
        balanceAfter: existing.BalanceAfter,
        alreadyCharged: true,
      };
    }

    const policy = getTokenPricingPolicy();
    const defaultCommission = policy.marketplaceCommission ?? { rate: 0.08, floor: 1, ceiling: 50 };
    const [ratePct, floor, ceiling] = await Promise.all([
      this.settings.getFloat('marketplace.commission_rate', defaultCommission.rate),
      this.settings.getInt('marketplace.commission_floor_tokens', defaultCommission.floor),
      this.settings.getInt('marketplace.commission_ceiling_tokens', defaultCommission.ceiling),
    ]);

    const tokenValueCop = policy.unit.aiTokenValueCop ?? 20;
    const rawTokens = (params.saleAmountCop * ratePct) / tokenValueCop;
    const tokensCharged = Math.min(ceiling, Math.max(floor, Math.round(rawTokens)));

    return this.prisma.$transaction(async (tx) => {
      const latest = await tx.economyTokenLedger.findFirst({
        where: { AuthUserId: params.authUserId },
        orderBy: { CreatedAt: 'desc' },
        select: { BalanceAfter: true },
      });
      const balanceBefore = latest?.BalanceAfter ?? 0;
      if (balanceBefore < tokensCharged) {
        throw new BadRequestException(
          `Saldo insuficiente para comisión: necesitas ${tokensCharged} créditos, tienes ${balanceBefore}`,
        );
      }
      const balanceAfter = balanceBefore - tokensCharged;
      const row = await tx.economyTokenLedger.create({
        data: {
          AuthUserId: params.authUserId,
          Delta: -tokensCharged,
          BalanceAfter: balanceAfter,
          Reason: 'CONSUMPTION_MARKETPLACE_COMMISSION',
          Operation: operationKey,
          PricingVersion: policy.version,
          Metadata: {
            offerId: params.offerId,
            saleAmountCop: params.saleAmountCop,
            ratePct,
            ...(params.metadata ?? {}),
          },
        },
        select: { Id: true, BalanceAfter: true },
      });
      this.logger.log(
        `marketplace_commission authUserId=${params.authUserId} tokens=${tokensCharged} offerId=${params.offerId} saleAmountCop=${params.saleAmountCop}`,
      );
      return { ledgerId: row.Id, tokensCharged, balanceAfter: row.BalanceAfter, alreadyCharged: false };
    });
  }
}
