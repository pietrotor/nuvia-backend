export type CalendarDepositState = 'none' | 'pending' | 'verified';

export interface CalendarEventTitleCopyInput {
  serviceName: string;
  clientName: string | null;
}

export interface CalendarEventDescriptionCopyInput {
  // The word this business uses for the person it serves (cliente, paciente...).
  clientTerm: string;
  clientName: string | null;
  professionalName: string;
  branchName: string;
  depositState: CalendarDepositState;
  attended: boolean;
}

export interface CalendarEventCopyPort {
  title(input: CalendarEventTitleCopyInput): string;
  description(input: CalendarEventDescriptionCopyInput): string;
}

export const CALENDAR_EVENT_COPY_PORT = 'CalendarEventCopyPort';
