import { OrganizationController } from '../../src/organization/organization.controller';

describe('OrganizationController', () => {
  const service = {
    createOrganization: jest.fn(),
    createOrganizationUser: jest.fn(),
    sendVerification: jest.fn(),
    verifyEmailWithCode: jest.fn(),
    updateMembershipRole: jest.fn(),
    updateMembershipStatus: jest.fn(),
    getMembers: jest.fn(),
  };

  let controller: OrganizationController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new OrganizationController(service as any);
  });

  it('passes system key to create organization', async () => {
    service.createOrganization.mockResolvedValue({ id: 'org-1' });
    await controller.createOrganization('Bearer sys', { legalName: 'L', publicName: 'P' } as any);
    expect(service.createOrganization).toHaveBeenCalledWith('Bearer sys', expect.any(Object));
  });

  it('passes authorization to create org user', async () => {
    service.createOrganizationUser.mockResolvedValue({ user: { id: 'auth-1' } });
    await controller.createOrgUser('Bearer sys', { organizationId: 'org-1', email: 'u@u.com' } as any);
    expect(service.createOrganizationUser).toHaveBeenCalledWith('Bearer sys', expect.any(Object));
  });

  it('delegates verification flows', async () => {
    service.verifyEmailWithCode.mockResolvedValue({ success: true, message: 'ok' });
    service.sendVerification.mockResolvedValue({ success: true, message: 'sent' });

    await expect(controller.resendVerificationEmail({ email: 'x@y.com' } as any)).resolves.toEqual(
      expect.objectContaining({ success: true }),
    );
    await expect(controller.verifyEmail({ email: 'x@y.com', code: '123456' } as any)).resolves.toEqual(
      expect.objectContaining({ success: true }),
    );
    await expect(controller.verifyEmailSecure({ email: 'x@y.com', code: '123456' } as any)).resolves.toEqual(
      expect.objectContaining({ success: true }),
    );
  });

  it('passes system key to membership endpoints', async () => {
    service.updateMembershipRole.mockResolvedValue({ id: 'm1' });
    service.updateMembershipStatus.mockResolvedValue({ id: 'm1' });

    await controller.updateMembershipRole('Bearer sys', 'm1', { role: 'OWNER' } as any);
    await controller.updateMembershipStatus('Bearer sys', 'm1', { status: 'ACTIVE' } as any);

    expect(service.updateMembershipRole).toHaveBeenCalledWith('Bearer sys', 'm1', expect.any(Object));
    expect(service.updateMembershipStatus).toHaveBeenCalledWith('Bearer sys', 'm1', expect.any(Object));
  });

  it('passes system key on list members', async () => {
    service.getMembers.mockResolvedValue([]);
    await controller.getMembers('Bearer sys', 'org-1');
    expect(service.getMembers).toHaveBeenCalledWith('Bearer sys', 'org-1');
  });
});
