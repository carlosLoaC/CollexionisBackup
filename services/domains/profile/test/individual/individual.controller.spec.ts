import { IndividualController } from '../../src/individual/individual.controller';

describe('IndividualController', () => {
  const individualService = {
    create: jest.fn(),
    createProfileOnSignup: jest.fn(),
    getLeaderboard: jest.fn(),
    findOne: jest.fn(),
    findByAuthUserId: jest.fn(),
    findByUsername: jest.fn(),
    getStats: jest.fn(),
    getSummary: jest.fn(),
    update: jest.fn(),
    addXp: jest.fn(),
    createSettings: jest.fn(),
    getSettings: jest.fn(),
    updateSettings: jest.fn(),
    remove: jest.fn(),
    findAllAdmin: jest.fn(),
    activateProfile: jest.fn(),
    suspendProfile: jest.fn(),
    changeRole: jest.fn(),
  };

  let controller: IndividualController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new IndividualController(individualService as never);
  });

  it('delegates profile and settings operations', async () => {
    individualService.create.mockResolvedValue({ id: 'p1' });
    individualService.createProfileOnSignup.mockResolvedValue({ id: 'p2' });
    individualService.update.mockResolvedValue({ id: 'p1', updated: true });
    individualService.addXp.mockResolvedValue({ xp: 120 });
    individualService.createSettings.mockResolvedValue({ ok: true });
    individualService.getSettings.mockResolvedValue({ locale: 'es' });
    individualService.updateSettings.mockResolvedValue({ locale: 'en' });
    individualService.remove.mockResolvedValue({ deleted: true });

    await expect(controller.create({ authUserId: 'au1' } as never)).resolves.toEqual({ id: 'p1' });
    await expect(
      controller.createProfileOnSignup({ authUserId: 'au2', email: 'a@b.com', displayName: 'Ana' }),
    ).resolves.toEqual({ id: 'p2' });
    await expect(controller.update('p1', { displayName: 'Neo' } as never)).resolves.toEqual({ id: 'p1', updated: true });
    await expect(controller.addXp('p1', { xp: 20 } as never)).resolves.toEqual({ xp: 120 });
    await expect(controller.createSettings('p1', { language: 'es' } as never)).resolves.toEqual({ ok: true });
    await expect(controller.getSettings('p1')).resolves.toEqual({ locale: 'es' });
    await expect(controller.updateSettings('p1', { language: 'en' } as never)).resolves.toEqual({ locale: 'en' });
    await expect(controller.remove('p1')).resolves.toEqual({ deleted: true });

    expect(individualService.createSettings).toHaveBeenCalledWith({ language: 'es', profileId: 'p1' });
  });

  it('delegates read and leaderboard operations', async () => {
    individualService.getLeaderboard.mockResolvedValue([{ id: 'p1' }]);
    individualService.findOne.mockResolvedValue({ id: 'p1' });
    individualService.findByAuthUserId.mockResolvedValue({ id: 'p2' });
    individualService.findByUsername.mockResolvedValue({ id: 'p3' });
    individualService.getStats.mockResolvedValue({ xp: 100 });
    individualService.getSummary.mockResolvedValue({ profile: { id: 'p1' } });

    await expect(controller.getLeaderboard(20)).resolves.toEqual([{ id: 'p1' }]);
    await expect(controller.getLeaderboard(undefined)).resolves.toEqual([{ id: 'p1' }]);
    await expect(controller.findOne('p1')).resolves.toEqual({ id: 'p1' });
    await expect(controller.findByAuthUserId('auth-1')).resolves.toEqual({ id: 'p2' });
    await expect(controller.findByUsername('ana')).resolves.toEqual({ id: 'p3' });
    await expect(controller.getStats('p1')).resolves.toEqual({ xp: 100 });
    await expect(controller.getSummary('p1')).resolves.toEqual({ profile: { id: 'p1' } });

    expect(individualService.getLeaderboard).toHaveBeenCalledWith(20);
    expect(individualService.getLeaderboard).toHaveBeenCalledWith(100);
  });

  it('delegates admin operations with query normalization', async () => {
    individualService.findAllAdmin.mockResolvedValue({ items: [] });
    individualService.activateProfile.mockResolvedValue({ status: 'ACTIVE' });
    individualService.suspendProfile.mockResolvedValue({ status: 'SUSPENDED' });
    individualService.changeRole.mockResolvedValue({ role: 'ADMIN' });

    await expect(controller.findAllAdmin('2', '50', 'USER', 'ACTIVE', 'ana')).resolves.toEqual({ items: [] });
    await expect(controller.findAllAdmin(undefined, undefined, undefined, undefined, undefined)).resolves.toEqual({ items: [] });
    await expect(controller.activateProfile('p1')).resolves.toEqual({ status: 'ACTIVE' });
    await expect(controller.suspendProfile('p1')).resolves.toEqual({ status: 'SUSPENDED' });
    await expect(controller.changeRole('p1', { role: 'ADMIN' })).resolves.toEqual({ role: 'ADMIN' });

    expect(individualService.findAllAdmin).toHaveBeenCalledWith({
      page: 2,
      limit: 50,
      role: 'USER',
      status: 'ACTIVE',
      search: 'ana',
    });
    expect(individualService.findAllAdmin).toHaveBeenCalledWith({
      page: undefined,
      limit: undefined,
      role: undefined,
      status: undefined,
      search: undefined,
    });
    expect(individualService.changeRole).toHaveBeenCalledWith('p1', 'ADMIN');
  });
});
