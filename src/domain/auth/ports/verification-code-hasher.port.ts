export interface VerificationCodeHasherPort {
  generateCode(): string;
  hash(code: string): string;
  matches(code: string, hash: string): boolean;
  generateResetToken(): string;
  hashToken(token: string): string;
}

export const VERIFICATION_CODE_HASHER_PORT = 'VerificationCodeHasherPort';
