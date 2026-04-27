import { BadRequestException } from '@nestjs/common';
import { AdsController } from './ads.controller';

describe('AdsController', () => {
  const adsServiceMock: any = {
    previewCampaign: jest.fn(),
    trackImpression: jest.fn(),
    trackClick: jest.fn(),
    trackConversion: jest.fn(),
    getPerformanceSummary: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.SYSTEM_API_KEY = 'x'.repeat(32);
    process.env.SERVICE_TOKEN_INTERNAL = 'y'.repeat(32);
  });

  it('rejects impression when actor header is invalid', () => {
    const controller = new AdsController(adsServiceMock);

    expect(() => controller.trackImpression('actor-1', { campaignId: 'cmp-1', placementId: 'p-1' } as any)).toThrow(
      BadRequestException,
    );
  });

  it('accepts internal conversion with valid internal header', () => {
    const controller = new AdsController(adsServiceMock);
    adsServiceMock.trackConversion.mockReturnValue({ status: 'ok' });

    const result = controller.trackConversion('x'.repeat(32), '', '', {
      campaignId: 'cmp-1',
      conversionValueUsd: 10,
    } as any);

    expect(result).toEqual({ status: 'ok' });
    expect(adsServiceMock.trackConversion).toHaveBeenCalled();
  });
});
