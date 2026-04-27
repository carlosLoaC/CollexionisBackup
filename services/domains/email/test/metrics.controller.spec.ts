import { MetricsController } from '../src/metrics.controller';

describe('MetricsController', () => {
  const metricsService = {
    getPrometheusMetrics: jest.fn(),
    getMetrics: jest.fn(),
  };

  let controller: MetricsController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new MetricsController(metricsService as never);
  });

  it('returns prometheus metrics with plain text header', () => {
    metricsService.getPrometheusMetrics.mockReturnValue('metric 1');
    const response = {
      setHeader: jest.fn(),
      send: jest.fn(),
    };

    controller.getPrometheusMetrics(response as never);

    expect(response.setHeader).toHaveBeenCalledWith('Content-Type', 'text/plain; charset=utf-8');
    expect(response.send).toHaveBeenCalledWith('metric 1');
  });

  it('returns json metrics', () => {
    metricsService.getMetrics.mockReturnValue({ requests_total: 1 });

    expect(controller.getJsonMetrics()).toEqual({ requests_total: 1 });
  });
});
