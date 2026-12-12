import { Injectable } from '@nestjs/common';

import {
  CalendarDepositState,
  CalendarEventCopyPort,
  CalendarEventDescriptionCopyInput,
  CalendarEventTitleCopyInput,
} from '@domain/calendar-sync/ports/calendar-event-copy.port';

const DEPOSIT_LABEL: Record<CalendarDepositState, string | null> = {
  none: null,
  pending: 'pendiente de verificación',
  verified: 'verificada',
};

const capitalize = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1);

// What the doctor reads in their own calendar. The word for the person served
// comes from the business (cliente, clienta, paciente), never fixed here.
@Injectable()
export class CalendarEventCopyAdapter implements CalendarEventCopyPort {
  title(input: CalendarEventTitleCopyInput): string {
    const name = input.clientName?.trim();
    return name ? `${input.serviceName} - ${name}` : input.serviceName;
  }

  description(input: CalendarEventDescriptionCopyInput): string {
    const lines = [
      `${capitalize(input.clientTerm)}: ${input.clientName?.trim() || 'sin nombre'}`,
      `Sucursal: ${input.branchName}`,
    ];

    const deposit = DEPOSIT_LABEL[input.depositState];
    if (deposit) lines.push(`Seña: ${deposit}`);
    if (input.attended) lines.push('Estado: atendida');

    lines.push('', 'Agendada con Nuvi');
    return lines.join('\n');
  }
}
