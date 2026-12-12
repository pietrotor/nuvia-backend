import {
  AgentTone,
  EmojiPolicy,
} from '@domain/business-config/entities/business-config.entity';

export interface TenantVoice {
  agentName: string;
  tone: AgentTone;
  emojiPolicy: EmojiPolicy;
  // Already sanitized: it goes into the prompt as is. Null when the owner wrote nothing.
  businessDescription: string | null;
}
