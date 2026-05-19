import { Body, Controller, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma.service';
import {
  recomputeCascadeFromTransaction,
  recomputeCollectionMarketStats,
  recomputeItemMarketStats,
  recomputeItemVersionMarketStats,
} from './market-price-aggregation.util';
import { recomputeRarityCascade } from './rarity-cascade.util';

type RecomputeBody = {
  transactionId?: string;
  itemVersionId?: string;
  itemId?: string;
  collectionId?: string;
  source?: string;
};

@Controller('wiki/admin/market-price')
export class MarketPriceAdminController {
  constructor(private readonly prisma: PrismaService) {}

  private assertSystemKey(headers: {
    systemKey?: string;
    systemApiKey?: string;
    serviceToken?: string;
  }): void {
    const authorized = [
      process.env.SERVICE_SECRET,
      process.env.SERVICE_TOKEN_INTERNAL,
      process.env.SYSTEM_API_KEY,
    ]
      .filter((token): token is string => Boolean(token && token.trim()))
      .map((token) => token.trim());

    if (!authorized.length) throw new UnauthorizedException('SYSTEM_API_KEY not configured');

    const provided = [
      String(headers.systemKey || '').trim(),
      String(headers.systemApiKey || '').trim(),
      String(headers.serviceToken || '').trim(),
    ].filter(Boolean);

    const valid = provided.some((token) =>
      authorized.some((auth) => {
        if (token.length !== auth.length) return false;
        try {
          return timingSafeEqual(Buffer.from(token), Buffer.from(auth));
        } catch {
          return false;
        }
      }),
    );
    if (!valid) throw new UnauthorizedException('Invalid system key');
  }

  @Post('recompute')
  async recompute(
    @Headers('x-system-key') systemKey: string | undefined,
    @Headers('x-system-api-key') systemApiKey: string | undefined,
    @Headers('x-service-token') serviceToken: string | undefined,
    @Body() body: RecomputeBody,
  ) {
    this.assertSystemKey({ systemKey, systemApiKey, serviceToken });

    if (body.transactionId) {
      const result = await recomputeCascadeFromTransaction(this.prisma, {
        transactionId: body.transactionId,
        itemVersionId: body.itemVersionId || null,
        itemId: body.itemId || null,
        collectionId: body.collectionId || null,
      });
      await recomputeRarityCascade(this.prisma, {
        itemId: body.itemId || null,
        collectionId: body.collectionId || null,
      });
      return { ok: true, ...result };
    }

    const ctx = { source: body.source || 'AGGREGATION' };
    const out: any = {};
    if (body.itemVersionId) out.itemVersion = await recomputeItemVersionMarketStats(this.prisma, body.itemVersionId, ctx);
    if (body.itemId) out.item = await recomputeItemMarketStats(this.prisma, body.itemId, ctx);
    if (body.collectionId) out.collection = await recomputeCollectionMarketStats(this.prisma, body.collectionId, ctx);
    return { ok: true, ...out };
  }

  @Post('reconcile')
  async reconcile(
    @Headers('x-system-key') systemKey: string | undefined,
    @Headers('x-system-api-key') systemApiKey: string | undefined,
    @Headers('x-service-token') serviceToken: string | undefined,
    @Body() body: { sinceHours?: number; limit?: number } | undefined,
  ) {
    this.assertSystemKey({ systemKey, systemApiKey, serviceToken });

    const sinceHours = Math.max(1, Math.min(24 * 30, Number(body?.sinceHours) || 26));
    const limit = Math.max(1, Math.min(5000, Number(body?.limit) || 2000));
    const since = new Date(Date.now() - sinceHours * 60 * 60 * 1000);

    const txs = await this.prisma.tradingTransaction.findMany({
      where: {
        Status: 'COMPLETED',
        HasUnresolvedDispute: false,
        SettledAt: { gte: since },
      },
      select: {
        Id: true,
        ItemVersionId: true,
        ItemId: true,
        CollectionId: true,
      },
      orderBy: { SettledAt: 'desc' },
      take: limit,
    });

    const seen = new Set<string>();
    const targets: Array<{
      itemVersionId: string | null;
      itemId: string | null;
      collectionId: string | null;
    }> = [];
    for (const tx of txs) {
      const key = `${tx.ItemVersionId || ''}|${tx.ItemId || ''}|${tx.CollectionId || ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      targets.push({
        itemVersionId: tx.ItemVersionId,
        itemId: tx.ItemId,
        collectionId: tx.CollectionId,
      });
    }

    let ok = 0;
    let failed = 0;
    for (const t of targets) {
      try {
        await recomputeCascadeFromTransaction(this.prisma, {
          transactionId: 'reconcile-admin',
          itemVersionId: t.itemVersionId,
          itemId: t.itemId,
          collectionId: t.collectionId,
        });
        await recomputeRarityCascade(this.prisma, {
          itemId: t.itemId,
          collectionId: t.collectionId,
        });
        ok++;
      } catch {
        failed++;
      }
    }

    return {
      ok: true,
      sinceHours,
      scannedTransactions: txs.length,
      uniqueTargets: targets.length,
      recomputed: ok,
      failed,
    };
  }
}
