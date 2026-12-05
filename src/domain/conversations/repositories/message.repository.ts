import {
  Message,
  MessageDirection,
  MessageKind,
} from '../entities/message.entity';

export interface RecordMessageData {
  conversationId: string;
  providerMessageId: string;
  inReplyToProviderMessageId?: string | null;
  relatedAppointmentId?: string | null;
  direction: MessageDirection;
  kind: MessageKind;
  content: string | null;
  promptFingerprint?: string | null;
  occurredAt: Date;
}

export interface MessageRepository {
  recordIfNew(data: RecordMessageData): Promise<Message | null>;
  hasReplyTo(providerMessageId: string): Promise<boolean>;
  // Cheapest check that this job still owns the turn: one indexed row, not the
  // twenty-message history the orchestrator needs for context.
  lastInbound(conversationId: string): Promise<Message | null>;
  findRecent(conversationId: string, limit: number): Promise<Message[]>;
  findByConversation(
    conversationId: string,
    input: { limit: number; offset: number },
  ): Promise<Message[]>;
  findByProviderMessageId(providerMessageId: string): Promise<Message | null>;
  findByProviderMessageIds(providerMessageIds: string[]): Promise<Message[]>;
}

export const MESSAGE_REPOSITORY = 'MessageRepository';
