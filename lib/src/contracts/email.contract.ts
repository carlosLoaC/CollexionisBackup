// contracts/email.contract.ts
import { EmailProvider } from '../enums/email-provider.enum';

export interface EmailResponse {
  messageId: string;
  success: boolean;
  timestamp: Date;
  provider: EmailProvider;
}

export interface EmailTemplate {
  name: string;
  subject: string;
  html: string;
}

// Dummy export to ensure this file is emitted as a real JS module
export const __email_contract_marker = true;
