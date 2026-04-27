import { SecurityHeadersMiddleware } from '../../src/middleware/security-headers.middleware';

describe('SecurityHeadersMiddleware', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('sets baseline security headers', () => {
    process.env.NODE_ENV = 'test';
    const middleware = new SecurityHeadersMiddleware();

    const req: any = {};
    const next = jest.fn();
    const headers: Record<string, string> = {};
    const res: any = {
      setHeader: jest.fn((k: string, v: string) => {
        headers[k] = v;
      }),
    };

    middleware.use(req, res, next);

    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(headers['Cache-Control']).toBe('no-store');
    expect(headers['Strict-Transport-Security']).toBeUndefined();
    expect(next).toHaveBeenCalled();
  });

  it('adds HSTS in production', () => {
    process.env.NODE_ENV = 'production';
    const middleware = new SecurityHeadersMiddleware();

    const req: any = {};
    const next = jest.fn();
    const headers: Record<string, string> = {};
    const res: any = {
      setHeader: jest.fn((k: string, v: string) => {
        headers[k] = v;
      }),
    };

    middleware.use(req, res, next);

    expect(headers['Strict-Transport-Security']).toContain('max-age=31536000');
    expect(next).toHaveBeenCalled();
  });
});
