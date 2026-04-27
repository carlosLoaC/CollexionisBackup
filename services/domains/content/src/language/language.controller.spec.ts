import { LanguageController } from './language.controller';

describe('LanguageController', () => {
  const serviceMock: any = {
    listSupported: jest.fn(),
    getNamespace: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it('delegates language endpoints', () => {
    const controller = new LanguageController(serviceMock);
    serviceMock.listSupported.mockReturnValueOnce(['es', 'en']);
    serviceMock.getNamespace.mockReturnValueOnce({ common: { hi: 'hola' } });

    expect(controller.getSupported()).toEqual(['es', 'en']);
    expect(controller.getNamespace('es', 'common')).toEqual({ common: { hi: 'hola' } });
    expect(serviceMock.getNamespace).toHaveBeenCalledWith('es', 'common');
  });
});
