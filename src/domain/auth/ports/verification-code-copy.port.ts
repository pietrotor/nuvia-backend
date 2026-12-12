import { VerificationPurpose } from '../value-objects/verification-purpose.vo';

export interface EmailCopy {
  subject: string;
  html: string;
  text: string;
}

export interface VerificationCodeCopyInput {
  purpose: VerificationPurpose;
  recipientName: string;
  code: string;
  expiresInMinutes: number;
}

export interface PasswordChangedCopyInput {
  recipientName: string;
}

export interface VerificationCodeCopyPort {
  renderEmail(input: VerificationCodeCopyInput): EmailCopy;
  renderPasswordChangedEmail(input: PasswordChangedCopyInput): EmailCopy;
}

export const VERIFICATION_CODE_COPY_PORT = 'VerificationCodeCopyPort';
