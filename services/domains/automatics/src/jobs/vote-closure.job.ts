import { Injectable, Logger } from '@nestjs/common';

const GOVERNANCE_URL = process.env.GOVERNANCE_URL || 'http://localhost:3005';
const INTERNAL_SERVICE_KEY = process.env.INTERNAL_SERVICE_KEY || '';

/**
 * VoteClosureJob — Step 6 of the governance cycle.
 *
 * Runs on a configurable interval. Finds all community-voting suggestions that have exceeded
 * the expiry window and escalates them to PENDING_SYSTEM so a Collexionis
 * collaborator can decide.
 *
 * It calls the governance service via internal HTTP rather than sharing a
 * Prisma connection, keeping service boundaries clean.
 */
@Injectable()
export class VoteClosureJob {
  private readonly logger = new Logger(VoteClosureJob.name);

  private async postGovernance(path: string, body: Record<string, unknown>) {
    return fetch(`${GOVERNANCE_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Key': INTERNAL_SERVICE_KEY,
      },
      // Render cold-start safe (~60s wake + buffer) for inter-service call.
      signal: AbortSignal.timeout(90_000),
      body: JSON.stringify(body),
    });
  }

  async run(
    expiryMinutes?: number,
    expiryDays?: number,
    systemReviewExpiryMinutes?: number,
    expertReviewExpiryMinutes?: number,
  ): Promise<{
    escalated: number;
    communityToSystem: number;
    systemToExpert: number;
    expertClosedRejected: number;
  }> {
    this.logger.log('VoteClosureJob: starting...');

    const body: Record<string, unknown> = {};
    if (expiryMinutes !== undefined) body.communityExpiryMinutes = expiryMinutes;
    if (expiryDays !== undefined) body.expiryDays = expiryDays;
    if (systemReviewExpiryMinutes !== undefined) body.systemReviewExpiryMinutes = systemReviewExpiryMinutes;
    if (expertReviewExpiryMinutes !== undefined) body.expertReviewExpiryMinutes = expertReviewExpiryMinutes;

    const modernPaths = [
      '/api/governance/suggestions/reconcile-lifecycle',
      '/api/api/governance/suggestions/reconcile-lifecycle',
    ];
    const legacyPaths = [
      '/api/governance/suggestions/escalate-expired',
      '/api/api/governance/suggestions/escalate-expired',
    ];

    let response: Response | null = null;

    for (const path of modernPaths) {
      response = await this.postGovernance(path, body);
      if (response.status !== 404) break;
    }

    // Backward compatibility for governance deployments that still expose only
    // the legacy endpoint.
    if (response?.status === 404) {
      this.logger.warn(
        'VoteClosureJob: reconcile-lifecycle endpoint not found, falling back to legacy escalate-expired endpoint',
      );
      for (const path of legacyPaths) {
        response = await this.postGovernance(path, {
          expiryMinutes,
          expiryDays,
        });
        if (response.status !== 404) break;
      }
    }

    if (!response) {
      throw new Error('Governance lifecycle request failed before receiving a response');
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      this.logger.error(
        `VoteClosureJob: governance responded ${response.status} — ${text}`,
      );
      throw new Error(`Governance reconcile-lifecycle failed: ${response.status}`);
    }

    const result = (await response.json()) as {
      communityToSystem: number;
      systemToExpert: number;
      expertClosedRejected: number;
      escalated: number;
    };

    const communityToSystem = result.communityToSystem ?? result.escalated ?? 0;
    const systemToExpert = result.systemToExpert ?? 0;
    const expertClosedRejected = result.expertClosedRejected ?? 0;

    this.logger.log(
      `VoteClosureJob: community->system=${communityToSystem}, system->expert=${systemToExpert}, expert->rejected=${expertClosedRejected}`,
    );

    return {
      escalated: communityToSystem,
      communityToSystem,
      systemToExpert,
      expertClosedRejected,
    };
  }
}
