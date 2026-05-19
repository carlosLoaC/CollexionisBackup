/**
 * API Cliente para Auth Service
 */
import {
  AuthContextResponse,
  AuthCurrentUserResponse,
  AuthContextResponseSchema,
  AuthCurrentUserResponseSchema,
  AuthSignInRequest,
  AuthSignInRequestSchema,
  AuthSignInResponse,
  AuthSignInResponseSchema,
  AuthSignUpRequest,
  AuthSignUpRequestSchema,
  AuthSignUpResponse,
  AuthSignUpResponseSchema,
  AuthSimpleMessageResponse,
  AuthSimpleMessageResponseSchema,
  AuthVerifyEmailResponse,
  AuthVerifyEmailResponseSchema,
} from '../contracts/auth.contract';
import { getApiBase, httpClient } from './client';

const base = () => getApiBase('auth');

const parseOrThrow = <T>(label: string, parser: { parse: (value: unknown) => T }, value: unknown): T => {
  try {
    return parser.parse(value);
  } catch {
    throw new Error(`Invalid auth API response shape for ${label}`);
  }
};

export const authApi = {
  /**
   * Login de usuario
   */
  async login(credentials: AuthSignInRequest): Promise<AuthSignInResponse> {
    const payload = AuthSignInRequestSchema.parse(credentials);
    const response = await httpClient.post(`${base()}/individual/auth/signin`, payload, { credentials: 'include' });
    return parseOrThrow('login', AuthSignInResponseSchema, response);
  },

  /**
   * Registro de usuario
   */
  async register(data: AuthSignUpRequest): Promise<AuthSignUpResponse> {
    const payload = AuthSignUpRequestSchema.parse(data);
    const response = await httpClient.post(`${base()}/individual/auth/signup`, payload, { credentials: 'include' });
    return parseOrThrow('register', AuthSignUpResponseSchema, response);
  },

  /**
   * Captura liviana de email para la lista de pioneros sin crear cuenta.
   * Usado desde la landing page del mundial / coming soon.
   */
  async capturePioneerLead(data: {
    email: string;
    whatsappPhone?: string;
    whatsappConsent?: boolean;
    source?: string;
    locale?: string;
  }): Promise<{ captured: boolean }> {
    const response = await httpClient.post(`${base()}/individual/auth/pioneer-lead`, data);
    return response as { captured: boolean };
  },

  /**
   * Verificar email con código (individual)
   * Devuelve contexto completo de sesión + actor si el backend la genera (auto-login)
   */
  async verifyEmail(email: string, code: string): Promise<AuthVerifyEmailResponse> {
    const response = await httpClient.post(`${base()}/individual/auth/email/verify`, { email, code }, { credentials: 'include' });
    return parseOrThrow('verifyEmail', AuthVerifyEmailResponseSchema, response);
  },

  /**
   * Verificar email con código (org member)
   * Para miembros de organización invitados via createOrganizationUser()
   */
  async verifyOrgEmail(email: string, code: string): Promise<AuthVerifyEmailResponse> {
    const response = await httpClient.post(`${base()}/organization/auth/email/verify`, { email, code }, { credentials: 'include' });
    return parseOrThrow('verifyOrgEmail', AuthVerifyEmailResponseSchema, response);
  },

  /**
   * Reenviar código de verificación
   */
  async resendVerificationCode(email: string): Promise<AuthSimpleMessageResponse> {
    const response = await httpClient.post(`${base()}/individual/auth/email/resend`, { email }, { credentials: 'include' });
    return parseOrThrow('resendVerificationCode', AuthSimpleMessageResponseSchema, response);
  },

  /**
   * Solicitar recuperación de contraseña
   */
  async forgotPassword(email: string): Promise<AuthSimpleMessageResponse> {
    const response = await httpClient.post(`${base()}/individual/auth/password/reset/request`, { email }, { credentials: 'include' });
    return parseOrThrow('forgotPassword', AuthSimpleMessageResponseSchema, response);
  },

  /**
   * Verificar código de recuperación
   */
  async verifyPasswordResetCode(email: string, code: string): Promise<AuthSimpleMessageResponse> {
    const response = await httpClient.post(
      `${base()}/individual/auth/password/reset/verify`,
      { email, code },
      { credentials: 'include' },
    );
    return parseOrThrow('verifyPasswordResetCode', AuthSimpleMessageResponseSchema, response);
  },

  /**
   * Resetear contraseña usando email + código
   */
  async resetPassword(email: string, code: string, newPassword: string): Promise<AuthSimpleMessageResponse> {
    const response = await httpClient.post(
      `${base()}/individual/auth/password/reset/confirm`,
      { email, code, newPassword },
      { credentials: 'include' },
    );
    return parseOrThrow('resetPassword', AuthSimpleMessageResponseSchema, response);
  },

  /**
   * Logout
   */
  async logout(): Promise<void> {
    return httpClient.post(`${base()}/individual/auth/signout`, undefined, { credentials: 'include' });
  },

  /**
   * Obtener sesión actual
   */
  async getSession(): Promise<AuthCurrentUserResponse> {
    const response = await httpClient.get(`${base()}/individual/auth/me`, { credentials: 'include' });
    return parseOrThrow('getSession', AuthCurrentUserResponseSchema, response);
  },

  /**
   * Obtener contexto de actor para la sesión autenticada
   */
  async getContext(): Promise<AuthContextResponse> {
    const response = await httpClient.get(`${base()}/individual/auth/context`, { credentials: 'include' });
    return parseOrThrow('getContext', AuthContextResponseSchema, response);
  },

  /**
   * Obtener información del usuario actual
   */
  async getCurrentUser(): Promise<AuthCurrentUserResponse> {
    const response = await httpClient.get(`${base()}/individual/auth/me`, { credentials: 'include' });
    return parseOrThrow('getCurrentUser', AuthCurrentUserResponseSchema, response);
  },
};
