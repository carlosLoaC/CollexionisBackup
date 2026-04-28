import { z } from 'zod';

const NullableString = z.string().nullable().optional();
const DateLikeSchema = z.union([z.string(), z.date()]);
const LooseObjectSchema = z.object({}).passthrough();

export const AuthSessionSchema = z
  .object({
    access_token: z.string().optional(),
    refresh_token: z.string().optional(),
    expires_in: z.number().optional(),
    token_type: z.string().optional(),
    user: z
      .object({
        id: z.string().optional(),
        email: z.string().optional(),
        email_confirmed_at: z.string().nullable().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export const AuthPersonalContextSchema = z
  .object({
    actorId: z.string(),
    actorType: z.string(),
    role: z.string().optional(),
    profileId: NullableString,
    organizationId: NullableString,
    status: z.string().optional(),
  })
  .passthrough();

export const AuthOrganizationContextSchema = z
  .object({
    actorId: z.string(),
    organizationId: NullableString,
    profileId: NullableString,
    status: z.string().optional(),
    role: z.string().optional(),
    membershipId: z.string().optional(),
  })
  .passthrough();

export const AuthSignInRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const AuthSignUpRequestSchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(8),
    username: z.string().min(3).max(50).optional(),
    displayName: z.string().min(1).max(120).optional(),
    persona: z.string().optional(),
    acceptedTerms: z.boolean().optional(),
    betaFounder: z.boolean().optional(),
    leadSource: z.string().min(1).max(80).optional(),
    leadLocale: z.string().min(2).max(10).optional(),
    whatsappPhone: z.string().regex(/^\+[1-9]\d{6,14}$/).optional(),
    whatsappConsent: z.boolean().optional(),
  })
  .passthrough();

export const AuthSignInResponseSchema = z.object({
  session: AuthSessionSchema,
  authUserId: z.string(),
  actorId: z.string().nullable(),
  personal: AuthPersonalContextSchema.nullable(),
  organization: AuthOrganizationContextSchema.nullable(),
});

export const AuthRefreshResponseSchema = z
  .object({
    session: AuthSessionSchema,
  })
  .passthrough();

export const AuthSignUpResponseSchema = z
  .object({
    user: z.unknown(),
    requiresVerification: z.boolean(),
    email: z.string().email(),
    message: z.string(),
  })
  .passthrough();

export const AuthContextResponseSchema = z.object({
  authUserId: z.string(),
  actorId: z.string().nullable(),
  personal: AuthPersonalContextSchema.nullable(),
  organization: AuthOrganizationContextSchema.nullable(),
});

export const AuthVerifyEmailResponseSchema = z
  .object({
    success: z.boolean(),
    message: z.string(),
    session: AuthSessionSchema.optional(),
    personal: AuthPersonalContextSchema.nullable().optional(),
    organization: AuthOrganizationContextSchema.nullable().optional(),
    actorMemberships: z.array(z.unknown()).optional(),
  })
  .passthrough();

export const AuthSimpleMessageResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

export const AuthSignOutResponseSchema = z
  .object({
    success: z.boolean(),
  })
  .passthrough();

export const AuthDeleteAccountResponseSchema = z
  .object({
    success: z.boolean(),
    authUserId: z.string(),
    actorId: z.string().nullable().optional(),
    profileId: z.string().nullable().optional(),
    preservedLocalData: z.boolean().optional(),
  })
  .passthrough();

export const AuthSystemResetPasswordResponseSchema = z
  .object({
    id: z.string(),
  })
  .passthrough();

export const AuthDataExportResponseSchema = z
  .object({
    success: z.boolean(),
    exportId: z.string(),
    status: z.string(),
    requestedAt: DateLikeSchema.optional(),
    completedAt: DateLikeSchema.optional(),
    data: z.unknown().optional(),
  })
  .passthrough();

export const AuthDataExportStatusResponseSchema = z
  .object({
    exportId: z.string(),
    status: z.string(),
    requestedAt: DateLikeSchema.optional(),
    completedAt: DateLikeSchema.optional(),
  })
  .passthrough();

export const AuthDeletionRequestResponseSchema = z
  .object({
    success: z.boolean(),
    requestId: z.string(),
    status: z.string(),
    requestedAt: DateLikeSchema.optional(),
    gracePeriodEnd: DateLikeSchema.optional(),
    message: z.string().optional(),
  })
  .passthrough();

export const AuthDeletionStatusResponseSchema = z
  .object({
    requestId: z.string(),
    status: z.string(),
  })
  .passthrough();

export const AuthConsentsResponseSchema = z
  .object({
    authUserId: z.string(),
    consents: z.array(z.unknown()),
  })
  .passthrough();

export const AuthConsentUpdateResponseSchema = z
  .object({
    success: z.boolean(),
    consent: z.object({
      type: z.string(),
      given: z.boolean(),
    }).passthrough(),
  })
  .passthrough();

export const AuthAdminComplianceOverviewResponseSchema = z.object({
  lastAuditLogCount: z.number(),
  criticalAlerts: z.number(),
  pendingDeletions: z.number(),
  nonConsentedUsers: z.number(),
  failedLogins24h: z.number(),
  dataExportRequestsPending: z.number(),
});

export const AuthAdminConsentStatsResponseSchema = z.object({
  totalUsers: z.number(),
  fullyConsented: z.number(),
  partiallyConsented: z.number(),
  nonConsented: z.number(),
});

export const AuthAdminUserConsentsResponseSchema = z
  .object({
    authUserId: z.string(),
    consents: z.array(z.unknown()),
    auditTrail: z.array(z.unknown()),
  })
  .passthrough();

export const AuthAdminAuditLogsResponseSchema = z
  .object({
    logs: z.array(z.unknown()),
    total: z.number(),
  })
  .passthrough();

export const AuthAdminLoginAttemptsResponseSchema = z
  .object({
    attempts: z.array(z.unknown()),
  })
  .passthrough();

export const AuthAdminLoginStatsResponseSchema = z.object({
  totalLoginAttempts: z.number(),
  failedAttempts: z.number(),
  successRate: z.number(),
  activeAlerts: z.number(),
  lockedAccounts: z.number(),
  bannedIPs: z.number(),
});

export const AuthAdminFraudAlertsResponseSchema = z
  .object({
    alerts: z.array(z.unknown()),
  })
  .passthrough();

export const AuthAdminDeletionRequestsResponseSchema = z
  .object({
    requests: z.array(z.unknown()),
    stats: z.object({
      totalRequests: z.number(),
      pending: z.number(),
      scheduled: z.number(),
      completed: z.number(),
      cancelled: z.number(),
    }),
  })
  .passthrough();

export const AuthAdminBreachReportResponseSchema = z
  .object({
    success: z.boolean(),
    eventId: z.string(),
    dueDate: z.string(),
    message: z.string(),
  })
  .passthrough();

export const AuthAdminBreachPendingResponseSchema = z
  .object({
    count: z.number(),
    breaches: z.array(z.unknown()),
  })
  .passthrough();

export const AuthAdminBreachMarkReportedResponseSchema = z
  .object({
    success: z.boolean(),
    eventId: z.string(),
    message: z.string(),
  })
  .passthrough();

export const AuthOrganizationCreateResponseSchema = LooseObjectSchema;

export const AuthOrganizationCreateUserResponseSchema = z
  .object({
    user: z.unknown(),
    actor: z.unknown(),
    membership: z.unknown(),
  })
  .passthrough();

export const AuthOrganizationMembershipResponseSchema = LooseObjectSchema;

export const AuthOrganizationMembersResponseSchema = z.array(z.unknown());

export const AuthWebhookEmailVerifiedResponseSchema = z
  .object({
    success: z.boolean(),
    message: z.string().optional(),
    actorId: z.string().optional(),
    error: z.string().optional(),
  })
  .passthrough();

export const AuthHealthResponseSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.string(),
  service: z.literal('auth'),
  uptime: z.number(),
});

export const AuthMetricsResponseSchema = z.string();

export const AuthCurrentUserResponseSchema = z
  .object({
    id: z.string(),
    email: z.string().optional(),
    email_confirmed_at: z.string().nullable().optional(),
  })
  .passthrough();

export type AuthSession = z.infer<typeof AuthSessionSchema>;
export type AuthPersonalContext = z.infer<typeof AuthPersonalContextSchema>;
export type AuthOrganizationContext = z.infer<typeof AuthOrganizationContextSchema>;
export type AuthSignInRequest = z.infer<typeof AuthSignInRequestSchema>;
export type AuthSignUpRequest = z.infer<typeof AuthSignUpRequestSchema>;
export type AuthSignInResponse = z.infer<typeof AuthSignInResponseSchema>;
export type AuthRefreshResponse = z.infer<typeof AuthRefreshResponseSchema>;
export type AuthSignUpResponse = z.infer<typeof AuthSignUpResponseSchema>;
export type AuthContextResponse = z.infer<typeof AuthContextResponseSchema>;
export type AuthVerifyEmailResponse = z.infer<typeof AuthVerifyEmailResponseSchema>;
export type AuthSimpleMessageResponse = z.infer<typeof AuthSimpleMessageResponseSchema>;
export type AuthCurrentUserResponse = z.infer<typeof AuthCurrentUserResponseSchema>;
export type AuthSignOutResponse = z.infer<typeof AuthSignOutResponseSchema>;
export type AuthDeleteAccountResponse = z.infer<typeof AuthDeleteAccountResponseSchema>;
export type AuthSystemResetPasswordResponse = z.infer<typeof AuthSystemResetPasswordResponseSchema>;
export type AuthDataExportResponse = z.infer<typeof AuthDataExportResponseSchema>;
export type AuthDataExportStatusResponse = z.infer<typeof AuthDataExportStatusResponseSchema>;
export type AuthDeletionRequestResponse = z.infer<typeof AuthDeletionRequestResponseSchema>;
export type AuthDeletionStatusResponse = z.infer<typeof AuthDeletionStatusResponseSchema>;
export type AuthConsentsResponse = z.infer<typeof AuthConsentsResponseSchema>;
export type AuthConsentUpdateResponse = z.infer<typeof AuthConsentUpdateResponseSchema>;
export type AuthAdminComplianceOverviewResponse = z.infer<typeof AuthAdminComplianceOverviewResponseSchema>;
export type AuthAdminConsentStatsResponse = z.infer<typeof AuthAdminConsentStatsResponseSchema>;
export type AuthAdminUserConsentsResponse = z.infer<typeof AuthAdminUserConsentsResponseSchema>;
export type AuthAdminAuditLogsResponse = z.infer<typeof AuthAdminAuditLogsResponseSchema>;
export type AuthAdminLoginAttemptsResponse = z.infer<typeof AuthAdminLoginAttemptsResponseSchema>;
export type AuthAdminLoginStatsResponse = z.infer<typeof AuthAdminLoginStatsResponseSchema>;
export type AuthAdminFraudAlertsResponse = z.infer<typeof AuthAdminFraudAlertsResponseSchema>;
export type AuthAdminDeletionRequestsResponse = z.infer<typeof AuthAdminDeletionRequestsResponseSchema>;
export type AuthAdminBreachReportResponse = z.infer<typeof AuthAdminBreachReportResponseSchema>;
export type AuthAdminBreachPendingResponse = z.infer<typeof AuthAdminBreachPendingResponseSchema>;
export type AuthAdminBreachMarkReportedResponse = z.infer<typeof AuthAdminBreachMarkReportedResponseSchema>;
export type AuthOrganizationCreateResponse = z.infer<typeof AuthOrganizationCreateResponseSchema>;
export type AuthOrganizationCreateUserResponse = z.infer<typeof AuthOrganizationCreateUserResponseSchema>;
export type AuthOrganizationMembershipResponse = z.infer<typeof AuthOrganizationMembershipResponseSchema>;
export type AuthOrganizationMembersResponse = z.infer<typeof AuthOrganizationMembersResponseSchema>;
export type AuthWebhookEmailVerifiedResponse = z.infer<typeof AuthWebhookEmailVerifiedResponseSchema>;
export type AuthHealthResponse = z.infer<typeof AuthHealthResponseSchema>;
export type AuthMetricsResponse = z.infer<typeof AuthMetricsResponseSchema>;
