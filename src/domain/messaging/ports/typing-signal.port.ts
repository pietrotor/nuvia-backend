export interface TypingSignalPort {
  markComposing(input: {
    tenantId: string;
    clientPhoneE164: string;
    ttlMs?: number;
  }): Promise<void>;
  markPaused(input: {
    tenantId: string;
    clientPhoneE164: string;
  }): Promise<void>;
  isComposing(input: {
    tenantId: string;
    clientPhoneE164: string;
  }): Promise<boolean>;
}

export const TYPING_SIGNAL_PORT = 'TypingSignalPort';
