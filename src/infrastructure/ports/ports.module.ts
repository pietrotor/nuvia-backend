import { Global, Module } from '@nestjs/common';

import { CALENDAR_AUTHORIZATION_PORT } from '@domain/calendar-sync/ports/calendar-authorization.port';
import { EXTERNAL_CALENDAR_PORT } from '@domain/calendar-sync/ports/external-calendar.port';
import { CALENDAR_AUTHORIZATION_STATE_PORT } from '@domain/calendar-sync/ports/calendar-authorization-state.port';
import { LLM_PORT } from '@domain/agent/ports/llm.port';
import { CHAT_LABEL_PORT } from '@domain/messaging/ports/chat-label.port';
import { MESSAGING_PORT } from '@domain/messaging/ports/messaging.port';
import { OUTBOUND_SAFETY_PORT } from '@domain/messaging/ports/outbound-safety.port';
import { TYPING_SIGNAL_PORT } from '@domain/messaging/ports/typing-signal.port';
import { WHATSAPP_SESSION_PORT } from '@domain/messaging/ports/whatsapp-session.port';
import { OBJECT_STORAGE_PORT } from '@domain/storage/ports/object-storage.port';
import { RUNTIME_ENVIRONMENT_PORT } from '@domain/common/ports/runtime-environment.port';
import { CLOCK_PORT } from '@domain/common/ports/clock.port';
import { RECEIPT_IMAGE_CLASSIFIER_PORT } from '@domain/deposits/ports/receipt-image-classifier.port';
import { EMAIL_PORT } from '@domain/notifications/ports/email.port';
import { VERIFICATION_CODE_DELIVERY_PORT } from '@domain/auth/ports/verification-code-delivery.port';

import { OpenAiCompatibleLlmAdapter } from '../llm/openai-compatible-llm.adapter';
import { OpenRouterLlmAdapter } from '../llm/openrouter-llm.adapter';
import { AnthropicLlmAdapter } from '../llm/anthropic-llm.adapter';
import { ConfiguredLlmAdapter } from '../llm/configured-llm.adapter';
import { LocalObjectStorageAdapter } from '../storage/local-object-storage.adapter';
import { S3ObjectStorageAdapter } from '../storage/s3-object-storage.adapter';
import { ConfiguredObjectStorageAdapter } from '../storage/configured-object-storage.adapter';
import { EvolutionMessagingAdapter } from '../messaging/evolution-messaging.adapter';
import { EvolutionChatLabelAdapter } from '../messaging/evolution-chat-label.adapter';
import { EvolutionSessionAdapter } from '../messaging/evolution-session.adapter';
import { RuntimeEnvironmentAdapter } from '../config/runtime-environment.adapter';
import { SystemClockAdapter } from '../time/system-clock.adapter';
import { EvolutionApiClient } from '../messaging/evolution-api.client';
import {
  EVOLUTION_MESSAGING_ADAPTER,
  GatedMessagingAdapter,
} from '../messaging/gated-messaging.adapter';
import { OutboundSafetyGate } from '../messaging/outbound-safety.gate';
import { ConversationTurnGate } from '../messaging/conversation-turn.gate';
import { RedisTypingSignalAdapter } from '../messaging/redis-typing-signal.adapter';
import { RedisModule } from '../redis/redis.module';
import { TesseractReceiptImageClassifierAdapter } from '../ocr/tesseract-receipt-image-classifier.adapter';
import { ConsoleEmailAdapter } from '../email/console-email.adapter';
import { ResendEmailAdapter } from '../email/resend-email.adapter';
import { ConfiguredEmailAdapter } from '../email/configured-email.adapter';
import { AesGcmCredentialCipher } from '../crypto/aes-gcm-credential-cipher';
import { GoogleCalendarAuthorizationAdapter } from '../calendar/google/google-calendar-authorization.adapter';
import { GoogleCalendarAdapter } from '../calendar/google/google-calendar.adapter';
import { GoogleOAuthClientFactory } from '../calendar/google/google-oauth-client.factory';
import { RedisCalendarAuthorizationStateAdapter } from '../calendar/redis-calendar-authorization-state.adapter';
import { ChannelRoutingVerificationCodeDeliveryAdapter } from '../verification/channel-routing-verification-code-delivery.adapter';

@Global()
@Module({
  imports: [RedisModule],
  providers: [
    EvolutionApiClient,
    AnthropicLlmAdapter,
    OpenAiCompatibleLlmAdapter,
    OpenRouterLlmAdapter,
    ConfiguredLlmAdapter,
    LocalObjectStorageAdapter,
    S3ObjectStorageAdapter,
    ConfiguredObjectStorageAdapter,
    EvolutionMessagingAdapter,
    OutboundSafetyGate,
    ConversationTurnGate,
    RedisTypingSignalAdapter,
    {
      provide: EVOLUTION_MESSAGING_ADAPTER,
      useExisting: EvolutionMessagingAdapter,
    },
    { provide: OUTBOUND_SAFETY_PORT, useExisting: OutboundSafetyGate },
    { provide: TYPING_SIGNAL_PORT, useExisting: RedisTypingSignalAdapter },
    { provide: MESSAGING_PORT, useClass: GatedMessagingAdapter },
    { provide: CHAT_LABEL_PORT, useClass: EvolutionChatLabelAdapter },
    { provide: WHATSAPP_SESSION_PORT, useClass: EvolutionSessionAdapter },
    { provide: LLM_PORT, useExisting: ConfiguredLlmAdapter },
    {
      provide: OBJECT_STORAGE_PORT,
      useExisting: ConfiguredObjectStorageAdapter,
    },
    {
      provide: RUNTIME_ENVIRONMENT_PORT,
      useClass: RuntimeEnvironmentAdapter,
    },
    { provide: CLOCK_PORT, useClass: SystemClockAdapter },
    {
      provide: RECEIPT_IMAGE_CLASSIFIER_PORT,
      useClass: TesseractReceiptImageClassifierAdapter,
    },
    ConsoleEmailAdapter,
    ResendEmailAdapter,
    ConfiguredEmailAdapter,
    { provide: EMAIL_PORT, useExisting: ConfiguredEmailAdapter },
    ChannelRoutingVerificationCodeDeliveryAdapter,
    {
      provide: VERIFICATION_CODE_DELIVERY_PORT,
      useExisting: ChannelRoutingVerificationCodeDeliveryAdapter,
    },
    AesGcmCredentialCipher,
    GoogleOAuthClientFactory,
    GoogleCalendarAuthorizationAdapter,
    GoogleCalendarAdapter,
    RedisCalendarAuthorizationStateAdapter,
    { provide: EXTERNAL_CALENDAR_PORT, useExisting: GoogleCalendarAdapter },
    {
      provide: CALENDAR_AUTHORIZATION_PORT,
      useExisting: GoogleCalendarAuthorizationAdapter,
    },
    {
      provide: CALENDAR_AUTHORIZATION_STATE_PORT,
      useExisting: RedisCalendarAuthorizationStateAdapter,
    },
  ],
  exports: [
    MESSAGING_PORT,
    OUTBOUND_SAFETY_PORT,
    TYPING_SIGNAL_PORT,
    ConversationTurnGate,
    CHAT_LABEL_PORT,
    WHATSAPP_SESSION_PORT,
    LLM_PORT,
    OBJECT_STORAGE_PORT,
    RUNTIME_ENVIRONMENT_PORT,
    CLOCK_PORT,
    RECEIPT_IMAGE_CLASSIFIER_PORT,
    EMAIL_PORT,
    VERIFICATION_CODE_DELIVERY_PORT,
    CALENDAR_AUTHORIZATION_PORT,
    CALENDAR_AUTHORIZATION_STATE_PORT,
    EXTERNAL_CALENDAR_PORT,
    AesGcmCredentialCipher,
    GoogleOAuthClientFactory,
  ],
})
export class PortsModule {}
