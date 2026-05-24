/**
 * SettingsService
 *
 * Runtime-mutable configuration cache backed by the SystemSetting table.
 * All business thresholds (token prices, commission rates, bundle catalog,
 * pioneer discounts) live in the DB — never hardcoded in application code.
 *
 * TTL: 60 s in-process cache to absorb cold-start and Render free-tier
 * latency spikes. An ops update to SystemSetting takes effect on the next
 * cycle without a redeploy.
 */
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

const CACHE_TTL_MS = 60_000;

interface CacheEntry {
  value: string;
  expiresAt: number;
}

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private readonly cache = new Map<string, CacheEntry>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads a setting by key. Returns undefined when the key is not found.
   * Always returns a string; callers are responsible for type coercion.
   */
  async get(key: string): Promise<string | undefined> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    try {
      const row = await this.prisma.systemSetting.findUnique({
        where: { key },
        select: { value: true },
      });
      if (row) {
        this.cache.set(key, { value: row.value, expiresAt: Date.now() + CACHE_TTL_MS });
        return row.value;
      }
    } catch (err) {
      this.logger.warn(`SettingsService.get(${key}) DB read failed — using cached/default`, err as Error);
      if (cached) return cached.value;
    }

    return undefined;
  }

  /** Convenience: parse setting as JSON, return fallback on parse failure. */
  async getJson<T>(key: string, fallback: T): Promise<T> {
    const raw = await this.get(key);
    if (raw === undefined) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      this.logger.warn(`SettingsService.getJson(${key}) JSON parse failed`);
      return fallback;
    }
  }

  /** Convenience: parse setting as integer, return fallback on parse failure. */
  async getInt(key: string, fallback: number): Promise<number> {
    const raw = await this.get(key);
    if (raw === undefined) return fallback;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) ? n : fallback;
  }

  /** Convenience: parse setting as float, return fallback on parse failure. */
  async getFloat(key: string, fallback: number): Promise<number> {
    const raw = await this.get(key);
    if (raw === undefined) return fallback;
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  }

  /** Invalidates a specific key so the next read fetches from DB. */
  invalidate(key: string): void {
    this.cache.delete(key);
  }

  /** Drains the full cache (useful in testing). */
  flush(): void {
    this.cache.clear();
  }
}
