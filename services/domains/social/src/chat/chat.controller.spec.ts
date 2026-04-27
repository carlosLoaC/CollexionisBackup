import { ChatController } from './chat.controller';

describe('ChatController', () => {
  it('delegates status request to service', () => {
    const serviceMock = {
      getStatus: jest.fn().mockReturnValue({ domain: 'chat', status: 'active' }),
    };
    const controller = new ChatController(serviceMock as any);

    expect(controller.getStatus()).toEqual({ domain: 'chat', status: 'active' });
    expect(serviceMock.getStatus).toHaveBeenCalledTimes(1);
  });
});
