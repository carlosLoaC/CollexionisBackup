import { AchievementController } from '../../src/achievement/achievement.controller';

describe('AchievementController', () => {
  const achievementService = {
    create: jest.fn(),
    findAll: jest.fn(),
    listProfileAchievements: jest.fn(),
    findByCode: jest.fn(),
    unlock: jest.fn(),
  };

  let controller: AchievementController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new AchievementController(achievementService as never);
  });

  it('delegates create', async () => {
    const dto = { code: 'A1', title: 'First', xpReward: 100 };
    achievementService.create.mockResolvedValue({ id: '1' });

    await expect(controller.create(dto as never)).resolves.toEqual({ id: '1' });
    expect(achievementService.create).toHaveBeenCalledWith(dto);
  });

  it('delegates findAll', async () => {
    achievementService.findAll.mockResolvedValue([{ id: '1' }]);

    await expect(controller.findAll()).resolves.toEqual([{ id: '1' }]);
  });

  it('delegates listProfile', async () => {
    achievementService.listProfileAchievements.mockResolvedValue([{ id: '1' }]);

    await expect(controller.listProfile('profile-1')).resolves.toEqual([{ id: '1' }]);
    expect(achievementService.listProfileAchievements).toHaveBeenCalledWith('profile-1');
  });

  it('delegates findOne', async () => {
    achievementService.findByCode.mockResolvedValue({ code: 'A1' });

    await expect(controller.findOne('A1')).resolves.toEqual({ code: 'A1' });
  });

  it('delegates unlock', async () => {
    const dto = { profileId: 'p1', code: 'A1' };
    achievementService.unlock.mockResolvedValue({ unlocked: true });

    await expect(controller.unlock(dto as never)).resolves.toEqual({ unlocked: true });
    expect(achievementService.unlock).toHaveBeenCalledWith(dto);
  });
});
