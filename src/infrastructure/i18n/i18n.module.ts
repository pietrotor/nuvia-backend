import { Global, Module } from '@nestjs/common';

import { APPOINTMENT_NOTIFICATION_COPY_PORT } from '@domain/appointment-notifications/ports/appointment-notification-copy.port';
import { CALENDAR_EVENT_COPY_PORT } from '@domain/calendar-sync/ports/calendar-event-copy.port';
import { VERIFICATION_CODE_COPY_PORT } from '@domain/auth/ports/verification-code-copy.port';
import { AppointmentNotificationCopyAdapter } from './appointment-notification-copy.adapter';
import { CalendarEventCopyAdapter } from './calendar-event-copy.adapter';
import { ClientReminderCopyAdapter } from './client-reminder-copy.adapter';
import { VerificationCodeCopyAdapter } from './verification-code-copy.adapter';
import { I18nService } from './i18n.service';
import { CLIENT_REMINDER_COPY_PORT } from '@domain/reminders/ports/client-reminder-copy.port';

@Global()
@Module({
  providers: [
    I18nService,
    AppointmentNotificationCopyAdapter,
    ClientReminderCopyAdapter,
    VerificationCodeCopyAdapter,
    CalendarEventCopyAdapter,
    {
      provide: CALENDAR_EVENT_COPY_PORT,
      useExisting: CalendarEventCopyAdapter,
    },
    {
      provide: APPOINTMENT_NOTIFICATION_COPY_PORT,
      useExisting: AppointmentNotificationCopyAdapter,
    },
    {
      provide: CLIENT_REMINDER_COPY_PORT,
      useExisting: ClientReminderCopyAdapter,
    },
    {
      provide: VERIFICATION_CODE_COPY_PORT,
      useExisting: VerificationCodeCopyAdapter,
    },
  ],
  exports: [
    I18nService,
    APPOINTMENT_NOTIFICATION_COPY_PORT,
    CLIENT_REMINDER_COPY_PORT,
    VERIFICATION_CODE_COPY_PORT,
    CALENDAR_EVENT_COPY_PORT,
  ],
})
export class I18nModule {}
