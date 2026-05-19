import { Logger } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';

const logger = new Logger('SuggestionSimilarity');
export type SimilarityMatch = {
  entityId: string;
  entityName: string;
  score: number;
  reason?: string;
};

export type SimilarityThresholds = {
  autoApproveMax: number;
  publisherReviewMin: number;
  communityVotingMin: number;
};

type SimilarityCandidate = {
  id: string;
  name: string;
  data: Record<string, unknown>;
};

type SimilarityResult = {
  highestScore: number;
  matches: SimilarityMatch[];
  autoApprove: boolean;
  decision: SuggestionStatus;
};

function toPlainObject(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((entry) => toPlainObject(entry));
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    const normalized: Record<string, unknown> = {};
    for (const key of keys) {
      const plain = toPlainObject(obj[key]);
      if (plain !== undefined) normalized[key] = plain;
    }
    return normalized;
  }
  return value;
}

/**
 * Flatten an arbitrary value into a single string containing only the
 * VALUES (no keys, no JSON punctuation). Critical for similarity scoring:
 * including object keys like "name", "description", "year" causes those
 * tokens to appear in every candidate and artificially inflates Jaccard /
 * Dice / Levenshtein for unrelated entities.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function flattenValuesToString(value: unknown): string {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (v === null || v === undefined) return;
    if (typeof v === 'string') {
      const trimmed = v.trim();
      if (!trimmed) return;
      // FK ids / UUIDs are not semantic content; sharing them inflates
      // similarity for unrelated entities (e.g. same publisher).
      if (UUID_RE.test(trimmed)) return;
      out.push(trimmed);
      return;
    }
    if (typeof v === 'number' || typeof v === 'boolean') {
      out.push(String(v));
      return;
    }
    if (v instanceof Date) {
      out.push(v.toISOString());
      return;
    }
    if (Array.isArray(v)) {
      for (const entry of v) walk(entry);
      return;
    }
    if (typeof v === 'object') {
      for (const inner of Object.values(v as Record<string, unknown>)) walk(inner);
      return;
    }
  };
  walk(value);
  return out.join(' ');
}

function contentFromData(data: Record<string, unknown>): string {
  return flattenValuesToString(toPlainObject(data));
}

function tokenize(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
  return new Set(tokens);
}

function jaccardSimilarity(a: string, b: string): number {
  const at = tokenize(a);
  const bt = tokenize(b);
  if (at.size === 0 && bt.size === 0) return 0;

  let intersection = 0;
  for (const token of at) {
    if (bt.has(token)) intersection += 1;
  }
  const union = at.size + bt.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function ngrams(value: string, size: number): Set<string> {
  const normalized = value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (normalized.length < size) return new Set([normalized]);
  const out = new Set<string>();
  for (let i = 0; i <= normalized.length - size; i += 1) {
    out.add(normalized.slice(i, i + size));
  }
  return out;
}

function diceCoefficient(a: string, b: string, n = 2): number {
  const ag = ngrams(a, n);
  const bg = ngrams(b, n);
  if (!ag.size && !bg.size) return 0;

  let intersection = 0;
  for (const token of ag) {
    if (bg.has(token)) intersection += 1;
  }

  return (2 * intersection) / (ag.size + bg.size || 1);
}

function levenshteinDistance(a: string, b: string): number {
  const aa = a.toLowerCase();
  const bb = b.toLowerCase();
  const dp = Array.from({ length: aa.length + 1 }, () => new Array<number>(bb.length + 1).fill(0));

  for (let i = 0; i <= aa.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= bb.length; j += 1) dp[0][j] = j;

  for (let i = 1; i <= aa.length; i += 1) {
    for (let j = 1; j <= bb.length; j += 1) {
      const cost = aa[i - 1] === bb[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }

  return dp[aa.length][bb.length];
}

function levenshteinSimilarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length, 1);
  return 1 - levenshteinDistance(a, b) / maxLen;
}

function combinedSimilarity(a: string, b: string): number {
  const jaccard = jaccardSimilarity(a, b);
  const dice = diceCoefficient(a, b, 2);
  const edit = levenshteinSimilarity(a, b);
  return normalizeScore(jaccard * 0.35 + dice * 0.4 + edit * 0.25);
}

function normalizeScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  if (score < 0) return 0;
  if (score > 1) return 1;
  return score;
}

function resolveDecision(score: number, thresholds?: SimilarityThresholds): SuggestionStatus {
  const safe = {
    autoApproveMax: thresholds?.autoApproveMax ?? 0.4,
    publisherReviewMin: thresholds?.publisherReviewMin ?? 0.55,
    communityVotingMin: thresholds?.communityVotingMin ?? 0.75,
  };

  if (score <= safe.autoApproveMax) return SuggestionStatus.APPROVED;
  if (score >= safe.communityVotingMin) return SuggestionStatus.COMMUNITY_VOTING;
  if (score >= safe.publisherReviewMin) return SuggestionStatus.PUBLISHER_REVIEW;
  return SuggestionStatus.SYSTEM_REVIEW;
}

export async function evaluateSuggestionSimilarity(
  candidateData: Record<string, unknown>,
  existing: SimilarityCandidate[],
  thresholds?: SimilarityThresholds,
): Promise<SimilarityResult> {
  if (!existing.length) {
    return {
      highestScore: 0,
      matches: [],
      autoApprove: true,
      decision: SuggestionStatus.APPROVED,
    };
  }

  const NAME_KEYS = ['name', 'title', 'Name', 'Title'];
  const extractName = (data: Record<string, unknown>): string => {
    for (const key of NAME_KEYS) {
      const v = data[key];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return '';
  };
  const extractRest = (data: Record<string, unknown>): string => {
    const filtered: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
      if (NAME_KEYS.includes(k)) continue;
      filtered[k] = v;
    }
    return contentFromData(filtered);
  };

  const candidateName = extractName(candidateData);
  const candidateRest = extractRest(candidateData);

  /**
   * Weighted similarity: NAME dominates dedupe intent (70%), other fields
   * provide secondary signal (30%). If the candidate has no usable name we
   * fall back to full-content comparison.
   */
  const scorePair = (existingName: string, existingRest: string): number => {
    if (!candidateName || !existingName) {
      return combinedSimilarity(
        candidateName ? `${candidateName} ${candidateRest}` : candidateRest,
        existingName ? `${existingName} ${existingRest}` : existingRest,
      );
    }
    const nameScore = combinedSimilarity(candidateName, existingName);
    const restScore = combinedSimilarity(candidateRest, existingRest);
    return normalizeScore(nameScore * 0.7 + restScore * 0.3);
  };

  const ranking: Array<{ id: string; score: number }> = existing.map((entry) => {
    const existingName = entry.name?.trim() || extractName(entry.data);
    const existingRest = extractRest(entry.data);
    return { id: entry.id, score: scorePair(existingName, existingRest) };
  });

  const thresholdForHighReason = thresholds?.publisherReviewMin ?? 0.55;

  const matches = ranking
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((row) => {
      const entity = existing.find((entry) => entry.id === row.id);
      return {
        entityId: row.id,
        entityName: entity?.name || 'unknown',
        score: Math.round(row.score * 100),
        reason: row.score >= thresholdForHighReason ? 'high_similarity' : 'low_similarity',
      } satisfies SimilarityMatch;
    });

  const highestScore = matches.length ? matches[0].score / 100 : 0;
  const decision = resolveDecision(highestScore, thresholds);

  return {
    highestScore,
    matches,
    autoApprove: decision === SuggestionStatus.APPROVED,
    decision,
  };
}

export function rankDocumentsByQuerySimilarity<T extends { id: string; name?: string }>(
  query: string,
  rows: T[],
  content: (row: T) => string,
) {
  const q = String(query || '').trim();
  if (!q) return [] as Array<T & { similarity_score: number }>;

  return rows
    .map((row) => ({
      ...row,
      similarity_score: Number(combinedSimilarity(q, content(row)).toFixed(4)),
    }))
    .filter((row) => row.similarity_score > 0)
    .sort((a, b) => b.similarity_score - a.similarity_score);
}
