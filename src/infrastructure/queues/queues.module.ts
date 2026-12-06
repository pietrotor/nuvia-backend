import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { AppointmentNotificationsModule } from '@application/appointment-notifications/appointment-notifications.module';
import { CalendarSyncModule } from '@application/calendar-sync/calendar-sync.module';
import { DepositsApplicationModule } from '@application/deposits/deposits-application.module';
import { RemindersModule } from '@application/reminders/reminders.module';
import { AgentModule } from '@infrastructure/agent/agent.module';
import { EnsureHumanAttentionLabelUseCase } from '@application/messaging/use-cases/ensure-human-attention-label.use-case';
import { SyncConversationLabelUseCase } from '@application/conversations/use-cases/sync-conversation-label.use-case';
import { EvolutionWebhookParser } from '@infrastructure/messaging/evolution-webhook.parser';
import { DeliverVerificationCodeUseCase } from '@application/auth/use-cases/deliver-verification-code.use-case';
import { SendPasswordChangedNoticeUseCase } from '@application/auth/use-cases/send-password-changed-notice.use-case';
import { AUTH_DELIVERY_SCHEDULER_PORT } from '@domain/auth/ports/auth-delivery-scheduler.port';
import {
  APPOINTMENT_NOTIFICATIONS_QUEUE,
  APPOINTMENT_REMINDERS_QUEUE,
  AUTH_DELIVERY_QUEUE,
  CALENDAR_SYNC_QUEUE,
  INBOUND_MESSAGES_QUEUE,
} from './queue.constants';
import { BullAuthDeliverySchedulerAdapter } from './auth-delivery-scheduler.adapter';
import { AppointmentNotificationsProcessor } from './processors/appointment-notifications.processor';
import { AppointmentRemindersProcessor } from './processors/appointment-reminders.processor';
import { CalendarSyncProcessor } from './processors/calendar-sync.processor';
import { AuthDeliveryProcessor } from './processors/auth-delivery.processor';
import { InboundMessagesProcessor } from './processors/inbound-messages.processor';

export { INBOUND_MESSAGES_QUEUE } from './queue.constants';
export { APPOINTMENT_NOTIFICATIONS_QUEUE } from './queue.constants';
export { APPOINTMENT_REMINDERS_QUEUE } from './queue.constants';
export { AUTH_DELIVERY_QUEUE } from './queue.constants';
export { CALENDAR_SYNC_QUEUE } from './queue.constants';

@Global()
@Module({
  imports: [
    AgentModule,
    AppointmentNotificationsModule,
    RemindersModule,
    CalendarSyncModule,
    DepositsApplicationModule,
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST', 'localhost'),
          port: Number(config.get<string>('REDIS_PORT', '6379')),
          ...(config.get<string>('REDIS_PASSWORD')?.trim()
            ? { password: config.get<string>('REDIS_PASSWORD') }
            : {}),
        },
      }),
    }),
    BullModule.registerQueue(
      { name: INBOUND_MESSAGES_QUEUE },
      { name: APPOINTMENT_NOTIFICATIONS_QUEUE },
      { name: APPOINTMENT_REMINDERS_QUEUE },
      { name: AUTH_DELIVERY_QUEUE },
      { name: CALENDAR_SYNC_QUEUE },
    ),
  ],
  providers: [
    EvolutionWebhookParser,
    InboundMessagesProcessor,
    AppointmentNotificationsProcessor,
    AppointmentRemindersProcessor,
    AuthDeliveryProcessor,
    CalendarSyncProcessor,
    DeliverVerificationCodeUseCase,
    SendPasswordChangedNoticeUseCase,
    BullAuthDeliverySchedulerAdapter,
    {
      provide: AUTH_DELIVERY_SCHEDULER_PORT,
      useExisting: BullAuthDeliverySchedulerAdapter,
    },
    SyncConversationLabelUseCase,
    EnsureHumanAttentionLabelUseCase,
  ],
  exports: [BullModule, EvolutionWebhookParser, AUTH_DELIVERY_SCHEDULER_PORT],
})
export class QueuesModule {}
