import { DeletionPurgeScheduler } from '../../src/scheduler/deletion-purge.scheduler';

describe('DeletionPurgeScheduler', () => {
  const prisma = {
    accountDeletionRequest: {
      findMany: jest.fn(),
    },
    loginAttempt: {
      deleteMany: jest.fn(),
    },
  } as any;

  const deletionService = {
    executeScheduledDeletion: jest.fn(),
  } as any;

  const breachNotificationService = {
    getPendingNotifications: jest.fn(),
  } as any;

  let scheduler: DeletionPurgeScheduler;
  let loggerLogSpy: jest.SpyInstance;
  let loggerErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    scheduler = new DeletionPurgeScheduler(prisma, deletionService, breachNotificationService);
    loggerLogSpy = jest.spyOn<any, any>(scheduler['logger'], 'log').mockImplementation(() => undefined);
    loggerErrorSpy = jest.spyOn<any, any>(scheduler['logger'], 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('initializes without error', () => {
    expect(scheduler).toBeDefined();
  });

  it('schedules and clears intervals on lifecycle hooks', () => {
    jest.useFakeTimers();
    const setIntervalSpy = jest.spyOn(global, 'setInterval');
    const clearIntervalSpy = jest.spyOn(global, 'clearInterval');

    scheduler.onModuleInit();
    expect(setIntervalSpy).toHaveBeenCalledTimes(3);

    scheduler.onModuleDestroy();
    expect(clearIntervalSpy).toHaveBeenCalledTimes(3);

    setIntervalSpy.mockRestore();
    clearIntervalSpy.mockRestore();
  });

  it('executes pending account deletions', async () => {
    prisma.accountDeletionRequest.findMany.mockResolvedValueOnce([
      { authUserId: 'auth-1' },
      { authUserId: 'auth-2' },
    ]);
    deletionService.executeScheduledDeletion.mockResolvedValue(undefined);

    await scheduler.executePendingDeletions();

    expect(prisma.accountDeletionRequest.findMany).toHaveBeenCalled();
    expect(deletionService.executeScheduledDeletion).toHaveBeenCalledTimes(2);
    expect(loggerLogSpy).toHaveBeenCalledWith('Starting execution of pending account deletions');
  });

  it('handles errors while listing pending deletions', async () => {
    prisma.accountDeletionRequest.findMany.mockRejectedValueOnce(new Error('db error'));

    await scheduler.executePendingDeletions();

    expect(loggerErrorSpy).toHaveBeenCalledWith('Error executing pending deletions', expect.any(String));
  });

  it('handles per-user deletion failures without aborting the batch', async () => {
    prisma.accountDeletionRequest.findMany.mockResolvedValueOnce([{ authUserId: 'auth-1' }]);
    deletionService.executeScheduledDeletion.mockRejectedValueOnce(new Error('delete failed'));

    await scheduler.executePendingDeletions();

    expect(loggerErrorSpy).toHaveBeenCalledWith('Failed to delete user auth-1', expect.any(String));
  });

  it('cleans up old login attempts', async () => {
    prisma.loginAttempt.deleteMany.mockResolvedValueOnce({ count: 5 });

    await scheduler.cleanupOldLoginAttempts();

    expect(prisma.loginAttempt.deleteMany).toHaveBeenCalled();
    expect(loggerLogSpy).toHaveBeenCalledWith(expect.stringContaining('Cleaned up 5 old login attempt records'));
  });

  it('handles cleanup errors', async () => {
    prisma.loginAttempt.deleteMany.mockRejectedValueOnce(new Error('cleanup failed'));

    await scheduler.cleanupOldLoginAttempts();

    expect(loggerErrorSpy).toHaveBeenCalledWith('Error cleaning up login attempts', expect.any(String));
  });

  it('logs critical alert for overdue breach notifications', async () => {
    breachNotificationService.getPendingNotifications.mockResolvedValueOnce([
      { hoursRemaining: 12 },
      { hoursRemaining: -1 },
    ]);

    await scheduler.checkOverdueBreachNotifications();

    expect(loggerErrorSpy).toHaveBeenCalledWith(expect.stringContaining('CRITICAL'));
  });

  it('logs normal status when no breach notifications are overdue', async () => {
    breachNotificationService.getPendingNotifications.mockResolvedValueOnce([{ hoursRemaining: 2 }]);

    await scheduler.checkOverdueBreachNotifications();

    expect(loggerLogSpy).toHaveBeenCalledWith('Breach notification check completed. Pending events: 1');
  });

  it('handles breach notification check errors', async () => {
    breachNotificationService.getPendingNotifications.mockRejectedValueOnce(new Error('breach check failed'));

    await scheduler.checkOverdueBreachNotifications();

    expect(loggerErrorSpy).toHaveBeenCalledWith('Error checking breach notifications', expect.any(String));
  });
});
