import { JobExecutionLockService } from './job-execution-lock.service';

describe('JobExecutionLockService', () => {
  it('acquires and releases locks', () => {
    const service = new JobExecutionLockService();

    expect(service.tryAcquire('job-a')).toBe(true);
    expect(service.tryAcquire('job-a')).toBe(false);

    service.release('job-a');
    expect(service.tryAcquire('job-a')).toBe(true);
  });

  it('runIfAvailable skips when lock is already held', async () => {
    const service = new JobExecutionLockService();

    expect(service.tryAcquire('job-a')).toBe(true);
    const result = await service.runIfAvailable('job-a', async () => 'ok');

    expect(result).toEqual({ executed: false });
  });

  it('runIfAvailable releases lock after execution', async () => {
    const service = new JobExecutionLockService();

    const first = await service.runIfAvailable('job-a', async () => 'ok');
    expect(first).toEqual({ executed: true, result: 'ok' });

    const second = await service.runIfAvailable('job-a', async () => 'ok-2');
    expect(second).toEqual({ executed: true, result: 'ok-2' });
  });

  it('runIfAvailable releases lock after failures', async () => {
    const service = new JobExecutionLockService();

    await expect(
      service.runIfAvailable('job-a', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(service.tryAcquire('job-a')).toBe(true);
  });
});
