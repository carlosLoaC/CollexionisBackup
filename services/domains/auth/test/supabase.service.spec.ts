import { BadRequestException, InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { SupabaseService } from '../src/supabase.service';

const createClientMock = jest.fn();

jest.mock('@supabase/supabase-js', () => ({
  createClient: (...args: any[]) => createClientMock(...args),
}));

describe('SupabaseService', () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  const configService = {
    get: jest.fn(),
  };

  const makeJwt = (payload: Record<string, unknown>) => {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return `${header}.${body}.sig`;
  };

  const client = {
    auth: {
      admin: {
        createUser: jest.fn(),
        inviteUserByEmail: jest.fn(),
        signOut: jest.fn(),
        updateUserById: jest.fn(),
        deleteUser: jest.fn(),
        listUsers: jest.fn(),
        getUserById: jest.fn(),
        generateLink: jest.fn(),
      },
      signInWithPassword: jest.fn(),
      refreshSession: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      getUser: jest.fn(),
      verifyOtp: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.NODE_ENV;
    delete process.env.SUPABASE_STARTUP_HEALTHCHECK;
    delete process.env.SUPABASE_STARTUP_HEALTHCHECK_TIMEOUT_MS;

    configService.get.mockImplementation((key: string) => {
      if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
      if (key === 'SUPABASE_ANON_KEY') return 'anon-key';
      if (key === 'SUPABASE_SERVICE_ROLE_KEY') return 'service-role';
      return undefined;
    });
    // SupabaseService creates two clients (admin + anon). For unit tests,
    // returning the same mock object is enough.
    createClientMock.mockReturnValue(client);
    global.fetch = jest.fn();
  });

  afterAll(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it('throws when required supabase config is missing', () => {
    configService.get.mockReturnValue(undefined);
    expect(() => new SupabaseService(configService as any)).toThrow(InternalServerErrorException);
  });

  it('throws when anon key equals service role key', () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
      if (key === 'SUPABASE_ANON_KEY') return 'same-key';
      if (key === 'SUPABASE_SERVICE_ROLE_KEY') return 'same-key';
      return undefined;
    });

    expect(() => new SupabaseService(configService as any)).toThrow(InternalServerErrorException);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('maps createUser validation errors to BadRequestException', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.createUser.mockResolvedValue({ data: null, error: { message: 'invalid user' } });

    await expect(service.createUser('a@b.com', 'pass')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('maps createUser auth-provider key errors to InternalServerErrorException', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.createUser.mockResolvedValue({
      data: null,
      error: { message: 'Invalid API key', status: 401 },
    });

    await expect(service.createUser('a@b.com', 'pass')).rejects.toBeInstanceOf(InternalServerErrorException);
  });

  it('returns createUser data on success', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.createUser.mockResolvedValue({ data: { user: { id: 'u-created' } }, error: null });

    await expect(service.createUser('a@b.com', 'pass')).resolves.toEqual({ user: { id: 'u-created' } });
  });

  it('throws UnauthorizedException on auth error for sign in', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.signInWithPassword.mockResolvedValue({ data: null, error: { message: 'bad credentials' } });

    await expect(service.signIn('a@b.com', 'bad')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('returns signIn response when credentials are valid', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.signInWithPassword.mockResolvedValue({ data: { session: { access_token: 'ok' } }, error: null });

    await expect(service.signIn('a@b.com', 'good')).resolves.toEqual({ data: { session: { access_token: 'ok' } }, error: null });
  });

  it('delegates inviteUser and fails on auth errors', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.inviteUserByEmail.mockResolvedValue({ data: null, error: { message: 'blocked' } });
    await expect(service.inviteUser('x@y.com')).rejects.toBeInstanceOf(UnauthorizedException);

    client.auth.admin.inviteUserByEmail.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    await expect(service.inviteUser('x@y.com')).resolves.toEqual({ user: { id: 'u1' } });
  });

  it('delegates refresh/signout/password/user operations', async () => {
    const service = new SupabaseService(configService as any);

    client.auth.refreshSession.mockResolvedValue({ data: { session: { id: 's1' } }, error: null });
    await expect(service.refreshSession('r1')).resolves.toEqual({ session: { id: 's1' } });

    client.auth.admin.signOut.mockResolvedValue({ error: null });
    await expect(service.signOut('u1')).resolves.toEqual({ success: true });

    client.auth.resetPasswordForEmail.mockResolvedValue({ data: { sent: true }, error: null });
    await expect(service.sendPasswordReset('x@y.com', 'https://example.com')).resolves.toEqual({ sent: true });

    client.auth.admin.updateUserById.mockResolvedValue({ data: { id: 'u1' }, error: null });
    await expect(service.updatePassword('u1', 'newpass')).resolves.toEqual({ id: 'u1' });

    client.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    await expect(service.getUser('token')).resolves.toEqual({ id: 'u1' });

    client.auth.admin.updateUserById.mockResolvedValue({ error: null, data: { id: 'u1' } });
    await expect(service.confirmUserEmail('u1')).resolves.toEqual({ success: true });

    client.auth.admin.deleteUser.mockResolvedValue({ data: { id: 'u1' }, error: null });
    await expect(service.deleteUser('u1')).resolves.toEqual({ id: 'u1' });
  });

  it('throws UnauthorizedException when deleteUser fails', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.deleteUser.mockResolvedValue({ data: null, error: { message: 'denied' } });

    await expect(service.deleteUser('u1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('auto-corrects swapped anon/service-role keys', () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
      if (key === 'SUPABASE_ANON_KEY') return makeJwt({ role: 'service_role', ref: 'example' });
      if (key === 'SUPABASE_SERVICE_ROLE_KEY') return makeJwt({ role: 'anon', ref: 'example' });
      return undefined;
    });

    new SupabaseService(configService as any);

    expect(createClientMock).toHaveBeenNthCalledWith(
      1,
      'https://example.supabase.co',
      expect.stringContaining('.'),
      expect.any(Object),
    );
  });

  it('runs startup healthcheck in production and validates both keys', async () => {
    process.env.NODE_ENV = 'production';
    process.env.SUPABASE_STARTUP_HEALTHCHECK = 'true';
    configService.get.mockImplementation((key: string) => {
      if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
      if (key === 'SUPABASE_ANON_KEY') return makeJwt({ role: 'anon', ref: 'example' });
      if (key === 'SUPABASE_SERVICE_ROLE_KEY') return makeJwt({ role: 'service_role', ref: 'example' });
      return undefined;
    });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, status: 200 })
      .mockResolvedValueOnce({ ok: true, status: 200 });

    const service = new SupabaseService(configService as any);
    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('throws explicit error when startup healthcheck rejects anon key', async () => {
    process.env.NODE_ENV = 'production';
    process.env.SUPABASE_STARTUP_HEALTHCHECK = 'true';
    configService.get.mockImplementation((key: string) => {
      if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
      if (key === 'SUPABASE_ANON_KEY') return makeJwt({ role: 'anon', ref: 'example' });
      if (key === 'SUPABASE_SERVICE_ROLE_KEY') return makeJwt({ role: 'service_role', ref: 'example' });
      return undefined;
    });
    (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 401 });

    const service = new SupabaseService(configService as any);
    await expect(service.onModuleInit()).rejects.toBeInstanceOf(InternalServerErrorException);
  });

  it('returns null when listUsers fails', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.listUsers.mockResolvedValue({ data: null, error: { message: 'failed' } });

    await expect(service.getUserByEmail('x@y.com')).resolves.toBeNull();
  });

  it('returns matched user by email when listUsers succeeds', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.listUsers.mockResolvedValue({ data: { users: [{ email: 'x@y.com', id: 'u1' }] }, error: null });

    await expect(service.getUserByEmail('x@y.com')).resolves.toEqual({ email: 'x@y.com', id: 'u1' });
  });

  it('returns null when listUsers throws', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.listUsers.mockRejectedValue(new Error('network down'));

    await expect(service.getUserByEmail('x@y.com')).resolves.toBeNull();
  });

  it('fails signInAsAdmin when user lookup fails', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.getUserById.mockResolvedValue({ data: { user: null }, error: { message: 'not found' } });

    await expect(service.signInAsAdmin('u1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('fails signInAsAdmin when generateLink fails', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.getUserById.mockResolvedValue({ data: { user: { email: 'u@u.com' } }, error: null });
    client.auth.admin.generateLink.mockResolvedValue({ data: null, error: { message: 'cannot link' } });

    await expect(service.signInAsAdmin('u1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('fails signInAsAdmin when action link is missing', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.getUserById.mockResolvedValue({ data: { user: { email: 'u@u.com' } }, error: null });
    client.auth.admin.generateLink.mockResolvedValue({ data: { properties: {} }, error: null });

    await expect(service.signInAsAdmin('u1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('fails signInAsAdmin when token hash is missing', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.getUserById.mockResolvedValue({ data: { user: { email: 'u@u.com' } }, error: null });
    client.auth.admin.generateLink.mockResolvedValue({ data: { properties: { email_action_link: 'https://example.com' } }, error: null });

    await expect(service.signInAsAdmin('u1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('fails signInAsAdmin when verifyOtp returns error', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.getUserById.mockResolvedValue({ data: { user: { email: 'u@u.com' } }, error: null });
    client.auth.admin.generateLink.mockResolvedValue({
      data: { properties: { email_action_link: 'https://example.com/?token_hash=abc' } },
      error: null,
    });
    client.auth.verifyOtp.mockResolvedValue({ data: null, error: { message: 'otp fail' } });

    await expect(service.signInAsAdmin('u1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('fails signInAsAdmin when session cannot be created', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.getUserById.mockResolvedValue({ data: { user: { email: 'u@u.com' } }, error: null });
    client.auth.admin.generateLink.mockResolvedValue({
      data: { properties: { email_action_link: 'https://example.com/?token_hash=abc' } },
      error: null,
    });
    client.auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: null });

    await expect(service.signInAsAdmin('u1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('returns session when signInAsAdmin verifyOtp succeeds', async () => {
    const service = new SupabaseService(configService as any);
    client.auth.admin.getUserById.mockResolvedValue({ data: { user: { email: 'u@u.com' } }, error: null });
    client.auth.admin.generateLink.mockResolvedValue({
      data: { properties: { email_action_link: 'https://example.com/?token_hash=abc' } },
      error: null,
    });
    client.auth.verifyOtp.mockResolvedValue({ data: { session: { access_token: 'token' } }, error: null });

    await expect(service.signInAsAdmin('u1')).resolves.toEqual({ session: { access_token: 'token' } });
  });
});
