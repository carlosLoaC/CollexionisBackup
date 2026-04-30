import { BadRequestException } from '@nestjs/common';
import { EmailController } from '../src/email.controller';

describe('EmailController', () => {
  const emailService = {
    sendVerificationEmail: jest.fn(),
    sendVerificationCode: jest.fn(),
    sendWelcomeEmail: jest.fn(),
    sendWelcomePioneerEmail: jest.fn(),
    sendInvitationEmail: jest.fn(),
    sendPasswordResetEmail: jest.fn(),
    sendTransactionCompletedEmail: jest.fn(),
    sendActorUpgradedEmail: jest.fn(),
    sendTeamWelcomeEmail: jest.fn(),
    sendCongratulationsEmail: jest.fn(),
    listTemplates: jest.fn(),
    getTemplate: jest.fn(),
    reloadTemplates: jest.fn(),
    health: jest.fn(),
  };

  let controller: EmailController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new EmailController(emailService as never);
  });

  it('delegates verification and verification-code', async () => {
    emailService.sendVerificationEmail.mockResolvedValue({ success: true });
    emailService.sendVerificationCode.mockResolvedValue({ success: true });

    await expect(
      controller.sendVerification({
        email: 'a@b.com',
        code: '123456',
        verificationUrl: undefined,
        name: 'Ana',
        expiresIn: '10 minutos',
      }),
    ).resolves.toEqual({ success: true });

    await expect(
      controller.sendVerificationCode({
        email: 'a@b.com',
        code: '123456',
      }),
    ).resolves.toEqual({ success: true });
  });

  it('delegates welcome family endpoints', async () => {
    emailService.sendWelcomeEmail.mockResolvedValue({ success: true });
    emailService.sendWelcomePioneerEmail.mockResolvedValue({ success: true });
    emailService.sendTeamWelcomeEmail.mockResolvedValue({ success: true });

    await expect(controller.sendWelcome({ email: 'a@b.com', name: 'Ana', actorType: 'collector' })).resolves.toEqual({
      success: true,
    });
    await expect(controller.sendWelcomePioneer({ email: 'a@b.com', name: 'Ana' })).resolves.toEqual({ success: true });
    await expect(controller.sendTeamWelcome({ email: 'a@b.com', name: 'Ana', role: 'admin' })).resolves.toEqual({
      success: true,
    });
  });

  it('delegates invitation/password/transaction/upgrade/congratulations', async () => {
    emailService.sendInvitationEmail.mockResolvedValue({ success: true });
    emailService.sendPasswordResetEmail.mockResolvedValue({ success: true });
    emailService.sendTransactionCompletedEmail.mockResolvedValue({ success: true });
    emailService.sendActorUpgradedEmail.mockResolvedValue({ success: true });
    emailService.sendCongratulationsEmail.mockResolvedValue({ success: true });

    await expect(
      controller.sendInvitation({
        email: 'a@b.com',
        invitedBy: 'Carlos',
        actorName: 'Org',
        role: 'member',
        token: 'tk',
      }),
    ).resolves.toEqual({ success: true });

    await expect(
      controller.sendPasswordReset({
        email: 'a@b.com',
        code: '654321',
        resetUrl: undefined,
        name: 'Ana',
        expiresIn: '1 hora',
      }),
    ).resolves.toEqual({ success: true });

    await expect(
      controller.sendTransactionCompleted({
        email: 'a@b.com',
        transactionId: 'tx-1',
        details: 'ok',
      }),
    ).resolves.toEqual({ success: true });

    await expect(
      controller.sendActorUpgraded({
        email: 'a@b.com',
        name: 'Ana',
        oldType: 'user',
        newType: 'collector',
      }),
    ).resolves.toEqual({ success: true });

    await expect(
      controller.sendCongratulations({
        email: 'a@b.com',
        name: 'Ana',
        achievement: 'milestone',
        message: 'great',
      }),
    ).resolves.toEqual({ success: true });
  });

  it('returns template list, template details and reload status', async () => {
    emailService.listTemplates.mockResolvedValue(['verification']);
    emailService.getTemplate.mockReturnValue({ name: 'verification' });
    emailService.health.mockResolvedValue({ status: 'ok' });

    await expect(controller.listTemplates()).resolves.toEqual(['verification']);
    await expect(controller.getTemplate('verification')).resolves.toEqual({ name: 'verification' });
    await expect(controller.reloadTemplates()).resolves.toEqual({ success: true, message: 'Templates reloaded' });
    await expect(controller.health()).resolves.toEqual({ status: 'ok' });
    expect(emailService.reloadTemplates).toHaveBeenCalledTimes(1);
  });

  it('throws BadRequestException when template does not exist', async () => {
    emailService.getTemplate.mockReturnValue(undefined);

    await expect(controller.getTemplate('missing')).rejects.toBeInstanceOf(BadRequestException);
  });
});
