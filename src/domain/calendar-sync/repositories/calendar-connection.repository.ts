import { CalendarConnection } from '../entities/calendar-connection.entity';
import { CalendarProvider } from '../value-objects/calendar-provider.vo';
import { SealedCredential } from '../value-objects/sealed-credential.vo';

export interface CreateCalendarConnectionData {
  professionalId: string;
  provider: CalendarProvider;
  accountEmail: string;
  calendarId: string;
  credential: SealedCredential;
  connectedByUserId: string | null;
  connectedAt: Date;
}

export interface CalendarConnectionRepository {
  create(data: CreateCalendarConnectionData): Promise<CalendarConnection>;
  save(connection: CalendarConnection): Promise<CalendarConnection>;
  findById(id: string): Promise<CalendarConnection | null>;
  // The live connection of a professional: active or waiting for reauthorization.
  findCurrentByProfessional(
    professionalId: string,
  ): Promise<CalendarConnection | null>;
  findActiveByProfessional(
    professionalId: string,
  ): Promise<CalendarConnection | null>;
}

export const CALENDAR_CONNECTION_REPOSITORY = 'CalendarConnectionRepository';
