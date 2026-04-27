export interface VerificationCodeRecord {
  codeHash: string;
  email: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  lockedUntil?: number;
  lastSentAt: number;
}

export interface PasswordResetCodeRecord {
  codeHash: string;
  email: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  lockedUntil?: number;
  lastSentAt: number;
}
