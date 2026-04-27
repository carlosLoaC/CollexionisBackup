import { OrganizationController } from '../../src/organization/organization.controller';

describe('OrganizationController', () => {
  const organizationService = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    getStats: jest.fn(),
    update: jest.fn(),
    updateProfile: jest.fn(),
    createSettings: jest.fn(),
    getSettings: jest.fn(),
    updateSettings: jest.fn(),
    addMember: jest.fn(),
    updateMembership: jest.fn(),
    removeMember: jest.fn(),
    getMembers: jest.fn(),
    addReputation: jest.fn(),
    remove: jest.fn(),
  };

  let controller: OrganizationController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new OrganizationController(organizationService as never);
  });

  it('delegates core organization operations', async () => {
    organizationService.create.mockResolvedValue({ id: 'org1' });
    organizationService.findAll.mockResolvedValue([{ id: 'org1' }]);
    organizationService.findOne.mockResolvedValue({ id: 'org1' });
    organizationService.getStats.mockResolvedValue({ members: 2 });
    organizationService.update.mockResolvedValue({ id: 'org1', updated: true });
    organizationService.updateProfile.mockResolvedValue({ bio: 'ok' });
    organizationService.remove.mockResolvedValue({ removed: true });

    await expect(controller.create({ name: 'Org' } as never)).resolves.toEqual({ id: 'org1' });
    await expect(controller.findAll('ACTIVE', 'TEAM')).resolves.toEqual([{ id: 'org1' }]);
    await expect(controller.findOne('org1')).resolves.toEqual({ id: 'org1' });
    await expect(controller.getStats('org1')).resolves.toEqual({ members: 2 });
    await expect(controller.update('org1', { displayName: 'Org 2' } as never)).resolves.toEqual({ id: 'org1', updated: true });
    await expect(controller.updateProfile('org1', { description: 'x' } as never)).resolves.toEqual({ bio: 'ok' });
    await expect(controller.remove('org1')).resolves.toEqual({ removed: true });

    expect(organizationService.findAll).toHaveBeenCalledWith({ status: 'ACTIVE', type: 'TEAM' });
  });

  it('delegates organization settings and membership operations', async () => {
    organizationService.createSettings.mockResolvedValue({ ok: true });
    organizationService.getSettings.mockResolvedValue({ locale: 'es' });
    organizationService.updateSettings.mockResolvedValue({ locale: 'en' });
    organizationService.addMember.mockResolvedValue({ id: 'm1' });
    organizationService.updateMembership.mockResolvedValue({ id: 'm1', role: 'admin' });
    organizationService.removeMember.mockResolvedValue({ removed: true });
    organizationService.getMembers.mockResolvedValue([{ id: 'm1' }]);
    organizationService.addReputation.mockResolvedValue({ score: 77 });

    await expect(controller.createSettings('org1', { timezone: 'UTC' } as never)).resolves.toEqual({ ok: true });
    await expect(controller.getSettings('org1')).resolves.toEqual({ locale: 'es' });
    await expect(controller.updateSettings('org1', { timezone: 'COT' } as never)).resolves.toEqual({ locale: 'en' });
    await expect(controller.addMember({ actorId: 'a1' } as never)).resolves.toEqual({ id: 'm1' });
    await expect(controller.updateMembership('m1', { role: 'admin' } as never)).resolves.toEqual({ id: 'm1', role: 'admin' });
    await expect(controller.removeMember('m1')).resolves.toEqual({ removed: true });
    await expect(controller.getMembers('actor-org')).resolves.toEqual([{ id: 'm1' }]);
    await expect(controller.addReputation('actor-org', { score: 1 } as never)).resolves.toEqual({ score: 77 });

    expect(organizationService.createSettings).toHaveBeenCalledWith({ timezone: 'UTC', organizationId: 'org1' });
    expect(organizationService.addReputation).toHaveBeenCalledWith('actor-org', { score: 1 });
  });
});
