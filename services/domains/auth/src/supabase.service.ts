import {
    BadRequestException,
    Injectable,
    InternalServerErrorException,
    Logger,
    OnModuleInit,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthError, AuthResponse, SupabaseClient, createClient } from '@supabase/supabase-js';

interface UserMetadata {
  role?: string;
  displayName?: string;
  username?: string;
  legalName?: string;
  publicName?: string;
  organizationId?: string;
  orgRole?: string;
}

type SupabaseUserRecord = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

@Injectable()
export class SupabaseService implements OnModuleInit {
  private readonly logger = new Logger(SupabaseService.name);
  private adminClient: SupabaseClient;
  private anonClient: SupabaseClient;
  private readonly isProduction = process.env.NODE_ENV === 'production';

  private readonly supabaseUrl: string;
  private readonly supabaseServiceRoleKey: string;
  private readonly supabaseAnonKey: string;

  constructor(private readonly configService: ConfigService) {
    const url = this.normalizeSupabaseUrl(this.configService.get<string>('SUPABASE_URL'));
    let serviceRoleKey = this.normalizeSupabaseKey(this.configService.get<string>('SUPABASE_SERVICE_ROLE_KEY'));
    let anonKey = this.normalizeSupabaseKey(this.configService.get<string>('SUPABASE_ANON_KEY'));

    if (!url || !serviceRoleKey || !anonKey) {
      throw new InternalServerErrorException('Supabase configuration is missing');
    }

    // Defensive: if keys were swapped in env, auto-correct based on JWT role.
    // This prevents production outages caused by mislabeling env vars.
    const servicePayload = this.decodeJwtPayload(serviceRoleKey);
    const anonPayload = this.decodeJwtPayload(anonKey);
    const serviceRole = servicePayload?.role;
    const anonRole = anonPayload?.role;
    if (serviceRole === 'anon' && anonRole === 'service_role') {
      this.logger.warn('Detected swapped Supabase keys; auto-correcting SUPABASE_ANON_KEY <-> SUPABASE_SERVICE_ROLE_KEY');
      const tmp = serviceRoleKey;
      serviceRoleKey = anonKey;
      anonKey = tmp;
    }

    if (serviceRoleKey === anonKey) {
      throw new InternalServerErrorException(
        'Invalid Supabase configuration: SUPABASE_ANON_KEY must be different from SUPABASE_SERVICE_ROLE_KEY',
      );
    }

    this.supabaseUrl = url;
    this.supabaseServiceRoleKey = serviceRoleKey;
    this.supabaseAnonKey = anonKey;

    this.validateKeyConfig(url, serviceRoleKey, anonKey);

    // Admin client (service role): used ONLY for server-side admin operations.
    this.adminClient = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Public client (anon): used for normal auth flows like signIn/refresh/getUser.
    // Using service-role for these endpoints can cause "Invalid API key".
    this.anonClient = createClient(url, anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  private normalizeSupabaseUrl(raw: string | undefined | null): string | undefined {
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!value) return undefined;
    return value.replace(/\/+$/, '');
  }

  private normalizeSupabaseKey(raw: string | undefined | null): string | undefined {
    let value = typeof raw === 'string' ? raw.trim() : '';
    if (!value) return undefined;

    // Strip surrounding quotes (common in some env UIs)
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1).trim();
    }

    // Strip optional Bearer prefix (people sometimes paste "Bearer <key>" from docs)
    if (/^bearer\s+/i.test(value)) {
      value = value.replace(/^bearer\s+/i, '').trim();
    }

    return value;
  }

  async onModuleInit() {
    const raw = String(process.env.SUPABASE_STARTUP_HEALTHCHECK ?? '').trim().toLowerCase();
    const enabled = raw ? raw !== 'false' : this.isProduction;
    if (!enabled) return;

    if (typeof fetch !== 'function') {
      if (this.isProduction) {
        throw new InternalServerErrorException('Runtime missing global fetch() required for Supabase startup healthcheck');
      }
      return;
    }

    const timeoutMsRaw = Number(process.env.SUPABASE_STARTUP_HEALTHCHECK_TIMEOUT_MS || 5000);
    const timeoutMs = Number.isFinite(timeoutMsRaw) && timeoutMsRaw > 0 ? timeoutMsRaw : 5000;

    // Validate anon key works for public Auth settings endpoint
    await this.fetchWithTimeout(
      `${this.supabaseUrl}/auth/v1/settings`,
      {
        headers: {
          apikey: this.supabaseAnonKey,
        },
      },
      timeoutMs,
      'SUPABASE_ANON_KEY',
    );

    // Validate service role key works for Admin API (minimal listUsers)
    await this.fetchWithTimeout(
      `${this.supabaseUrl}/auth/v1/admin/users?per_page=1&page=1`,
      {
        headers: {
          apikey: this.supabaseServiceRoleKey,
          Authorization: `Bearer ${this.supabaseServiceRoleKey}`,
        },
      },
      timeoutMs,
      'SUPABASE_SERVICE_ROLE_KEY',
    );
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    keyName: 'SUPABASE_ANON_KEY' | 'SUPABASE_SERVICE_ROLE_KEY',
  ) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => {
          controller.abort();
        }, timeoutMs)
      : null;

    try {
      const res = await fetch(url, {
        ...init,
        method: init.method || 'GET',
        signal: controller?.signal,
      });

      if (res.ok) return;

      // Don't leak response bodies (they can include internals); keep it deterministic.
      if (res.status === 401 || res.status === 403) {
        throw new InternalServerErrorException(
          `Supabase rejected ${keyName} (HTTP ${res.status}). Verify SUPABASE_URL matches the project for this key and remove any 'Bearer ' prefix/comillas`,
        );
      }

      throw new InternalServerErrorException(`Supabase healthcheck failed for ${keyName} (HTTP ${res.status})`);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new InternalServerErrorException(`Supabase healthcheck timed out for ${keyName} after ${timeoutMs}ms`);
      }
      if (err instanceof InternalServerErrorException) throw err;
      const message = err instanceof Error ? err.message : String(err);
      throw new InternalServerErrorException(`Supabase healthcheck failed for ${keyName}: ${message}`);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  private validateKeyConfig(url: string, serviceRoleKey: string, anonKey: string) {
    const projectRef = this.getProjectRef(url);
    const serviceRolePayload = this.decodeJwtPayload(serviceRoleKey);
    const anonPayload = this.decodeJwtPayload(anonKey);

    if (this.isProduction) {
      if (!projectRef) {
        throw new InternalServerErrorException('Invalid SUPABASE_URL: could not determine project ref');
      }
      if (!serviceRolePayload || !anonPayload) {
        throw new InternalServerErrorException(
          'Invalid Supabase configuration: SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY must be valid JWT keys',
        );
      }
    }

    if (!projectRef) {
      this.logger.warn('Supabase URL missing project ref; cannot validate key refs');
      return;
    }

    const serviceRoleRef = serviceRolePayload?.ref;
    const anonRef = anonPayload?.ref;

    if (serviceRoleRef && serviceRoleRef !== projectRef) {
      const payload = { projectRef, serviceRoleRef };
      if (this.isProduction) {
        throw new InternalServerErrorException(
          'Invalid Supabase configuration: SUPABASE_SERVICE_ROLE_KEY does not belong to SUPABASE_URL project',
        );
      }
      this.logger.warn('Supabase service role key ref does not match SUPABASE_URL project ref', payload);
    }

    if (anonRef && anonRef !== projectRef) {
      const payload = { projectRef, anonRef };
      if (this.isProduction) {
        throw new InternalServerErrorException(
          'Invalid Supabase configuration: SUPABASE_ANON_KEY does not belong to SUPABASE_URL project',
        );
      }
      this.logger.warn('Supabase anon key ref does not match SUPABASE_URL project ref', payload);
    }

    const serviceRole = serviceRolePayload?.role;
    const anonRole = anonPayload?.role;

    if (serviceRole && serviceRole !== 'service_role') {
      const payload = { role: serviceRole };
      if (this.isProduction) {
        throw new InternalServerErrorException(
          'Invalid Supabase configuration: SUPABASE_SERVICE_ROLE_KEY must be a service_role key',
        );
      }
      this.logger.warn('SUPABASE_SERVICE_ROLE_KEY does not look like a service role key', payload);
    }

    if (anonRole && anonRole !== 'anon') {
      const payload = { role: anonRole };
      if (this.isProduction) {
        throw new InternalServerErrorException('Invalid Supabase configuration: SUPABASE_ANON_KEY must be an anon key');
      }
      this.logger.warn('SUPABASE_ANON_KEY does not look like an anon key', payload);
    }
  }

  private getProjectRef(url: string): string | null {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname;
      const parts = host.split('.');
      return parts.length > 0 ? parts[0] : null;
    } catch {
      return null;
    }
  }

  private decodeJwtPayload(token: string): Record<string, unknown> | null {
    try {
      const parts = token.split('.');
      if (parts.length < 2) return null;
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const json = Buffer.from(padded, 'base64').toString('utf8');
      return JSON.parse(json);
    } catch {
      return null;
    }
  }

  async createUser(email: string, password: string, metadata: UserMetadata = {}, emailConfirm = false) {
    const { data, error } = await this.adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: emailConfirm,
      user_metadata: metadata,
    });

    if (error) {
      this.logger.warn('Supabase createUser error', {
        message: error.message,
        status: (error as AuthError)?.status ?? undefined,
        name: (error as AuthError)?.name ?? undefined,
      });

      const message = String(error.message || '').toLowerCase();
      const status = (error as AuthError)?.status;

      // Misconfiguration / upstream auth issues should be treated as server errors.
      if (message.includes('invalid api key') || status === 401 || status === 403) {
        throw new InternalServerErrorException(
          'Auth provider rejected the request (check SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY for the auth service)',
        );
      }

      // Return BadRequest for validation/registration errors
      throw new BadRequestException(`Error creating user: ${error.message}`);
    }

    return data;
  }

  async inviteUser(email: string, metadata: UserMetadata = {}) {
    const { data, error } = await this.adminClient.auth.admin.inviteUserByEmail(email, {
      data: metadata,
    });
    this.assertNoAuthError(error);
    return data;
  }

  async signIn(email: string, password: string): Promise<AuthResponse> {
    const response = await this.anonClient.auth.signInWithPassword({ email, password });
    this.assertNoAuthError(response.error);
    return response;
  }

  async refreshSession(refreshToken: string) {
    const response = await this.anonClient.auth.refreshSession({ refresh_token: refreshToken });
    this.assertNoAuthError(response.error);
    return response.data;
  }

  async signOut(userId: string) {
    const { error } = await this.adminClient.auth.admin.signOut(userId);
    this.assertNoAuthError(error);
    return { success: true };
  }

  async deleteUser(userId: string) {
    const { data, error } = await this.adminClient.auth.admin.deleteUser(userId);
    this.assertNoAuthError(error);
    return data;
  }

  async sendPasswordReset(email: string, redirectTo?: string) {
    const { data, error } = await this.anonClient.auth.resetPasswordForEmail(email, {
      redirectTo,
    });
    this.assertNoAuthError(error);
    return data;
  }

  async updatePassword(userId: string, newPassword: string) {
    const { data, error } = await this.adminClient.auth.admin.updateUserById(userId, {
      password: newPassword,
    });
    this.assertNoAuthError(error);
    return data;
  }

  async getUser(accessToken: string) {
    const response = await this.anonClient.auth.getUser(accessToken);
    this.assertNoAuthError(response.error);
    return response.data.user;
  }

  async getUserByEmail(email: string): Promise<SupabaseUserRecord | null> {
    // Supabase admin API doesn't expose a direct getUserByEmail helper.
    // We'll list users and find the matching email. For production consider
    // querying the auth.users table directly via Prisma or a dedicated admin endpoint.
    try {
      const { data, error } = await this.adminClient.auth.admin.listUsers({ perPage: 100 });
      if (error) {
        this.logger.warn('Error listing users from Supabase');
        return null;
      }
      const usersRaw = (data as { users?: Array<SupabaseUserRecord | null> } | null)?.users;
      const usersList = Array.isArray(usersRaw) ? usersRaw : [];
      return usersList.find((u) => u?.email === email) || null;
    } catch {
      this.logger.warn('Error fetching user by email');
      return null;
    }
  }

  async confirmUserEmail(userId: string) {
    const { error } = await this.adminClient.auth.admin.updateUserById(userId, {
      email_confirm: true,
    });
    this.assertNoAuthError(error);
    return { success: true };
  }

  async signInAsAdmin(userId: string) {
    // Obtener usuario para extraer email
    const { data: userData, error: userError } = await this.adminClient.auth.admin.getUserById(userId);
    if (userError || !userData.user) {
      throw new UnauthorizedException('Failed to fetch user');
    }

    // Generar sesión admin directa (solo en server-side)
    // Nota: Supabase no tiene endpoint para "sign in as admin"
    // En su lugar, generamos un token temporario o usamos refresh token si existe
    try {
      const { data, error } = await this.adminClient.auth.admin.generateLink({
        type: 'magiclink',
        email: userData.user.email!,
      });

      if (error) {
        throw error;
      }

      const parsedData = (data ?? {}) as {
        properties?: Record<string, unknown>;
        action_link?: string;
        email_action_link?: string;
      };
      const properties = parsedData.properties ?? {};
      const actionLink =
        (typeof properties['action_link'] === 'string' ? properties['action_link'] : undefined) ||
        (typeof properties['email_action_link'] === 'string' ? properties['email_action_link'] : undefined) ||
        parsedData.action_link ||
        parsedData.email_action_link ||
        null;

      let tokenHash: string | null =
        (typeof properties['token_hash'] === 'string' ? properties['token_hash'] : null) ||
        (typeof properties['hashed_token'] === 'string' ? properties['hashed_token'] : null);

      if (!tokenHash && actionLink) {
        // Extraer token_hash del link
        const url = new URL(actionLink);
        tokenHash = url.searchParams.get('token_hash');
      }

      if (!tokenHash) {
        this.logger.warn('signInAsAdmin missing token_hash from generateLink', {
          availablePropertyKeys: Object.keys(properties || {}),
          hasActionLink: Boolean(actionLink),
        });
        throw new UnauthorizedException('Failed to generate session token');
      }

      // Usar el token para obtener sesión
      const { data: sessionData, error: sessionError } = await this.anonClient.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'magiclink',
      });

      if (sessionError) throw sessionError;

      if (!sessionData?.session) {
        throw new UnauthorizedException('Failed to create session from verification token');
      }

      return { session: sessionData.session };
    } catch (err: unknown) {
      const error = err as { message?: string; name?: string; status?: number };
      this.logger.warn('signInAsAdmin failed', {
        message: error.message ?? String(err),
        name: error.name,
        status: error.status,
      });
      throw new UnauthorizedException('Failed to create session for verified user');
    }
  }

  private assertNoAuthError(error: AuthError | null) {
    if (error) {
      throw new UnauthorizedException(error.message);
    }
  }
}
