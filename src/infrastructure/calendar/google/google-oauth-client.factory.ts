import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

import { CalendarNotConfiguredError } from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';

export const GOOGLE_CALENDAR_EVENTS_SCOPE =
  'https://www.googleapis.com/auth/calendar.events';

// One place that reads the Google OAuth settings, shared by the consent flow
// and the calendar client. A missing setting fails here, in one clear error,
// instead of as an opaque 400 from Google.
@Injectable()
export class GoogleOAuthClientFactory {
  constructor(private readonly config: ConfigService) {}

  create(): OAuth2Client {
    return new OAuth2Client({
      clientId: this.require('GOOGLE_OAUTH_CLIENT_ID'),
      clientSecret: this.require('GOOGLE_OAUTH_CLIENT_SECRET'),
      redirectUri: this.require('GOOGLE_OAUTH_REDIRECT_URI'),
    });
  }

  get clientId(): string {
    return this.require('GOOGLE_OAUTH_CLIENT_ID');
  }

  private require(name: string): string {
    const value = this.config.get<string>(name)?.trim();
    if (!value) throw new CalendarNotConfiguredError(name);
    return value;
  }
}
