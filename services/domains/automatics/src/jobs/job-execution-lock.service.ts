import { Injectable } from '@nestjs/common';

@Injectable()
export class JobExecutionLockService {
  private readonly runningJobs = new Set<string>();

  tryAcquire(jobKey: string): boolean {
    const normalized = String(jobKey || '').trim();
    if (!normalized) return false;
    if (this.runningJobs.has(normalized)) return false;
    this.runningJobs.add(normalized);
    return true;
  }

  release(jobKey: string): void {
    const normalized = String(jobKey || '').trim();
    if (!normalized) return;
    this.runningJobs.delete(normalized);
  }

  async runIfAvailable<T>(jobKey: string, runner: () => Promise<T>): Promise<{ executed: true; result: T } | { executed: false }> {
    const acquired = this.tryAcquire(jobKey);
    if (!acquired) {
      return { executed: false };
    }

    try {
      const result = await runner();
      return { executed: true, result };
    } finally {
      this.release(jobKey);
    }
  }
}
