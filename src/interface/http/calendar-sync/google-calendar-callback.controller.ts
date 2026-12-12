import { Controller, Get, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';

import { CompleteProfessionalCalendarConnectionUseCase } from '@application/calendar-sync/use-cases/complete-professional-calendar-connection.use-case';
import { CalendarNotConfiguredError } from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';

const MAX_PARAM_LENGTH = 2048;
const PANEL_PROFESSIONALS_PATH = '/app/professionals';

// Public on purpose: Google sends the browser here with no session. The tenant
// is never read from this request; it comes from the one-time state that the
// owner's authenticated request stored.
@ApiTags('Calendar connections')
@Controller('calendar-connections/google/callback')
export class GoogleCalendarCallbackController {
  constructor(
    private readonly completeConnection: CompleteProfessionalCalendarConnectionUseCase,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Google OAuth callback',
    description:
      'Finishes the connection and redirects the browser to the panel with ?calendar=connected or ?calendar=error.',
  })
  @ApiResponse({ status: 302 })
  async callback(
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
    @Query('error') providerError?: string,
  ): Promise<void> {
    if (providerError || !isUsable(code) || !isUsable(state)) {
      res.redirect(
        this.redirectUrl({
          professionalId: null,
          failure: providerError ? 'access_denied' : 'invalid',
        }),
      );
      return;
    }

    const outcome = await this.completeConnection.execute({ code, state });
    res.redirect(
      this.redirectUrl({
        professionalId: outcome.professionalId,
        failure: outcome.failureCode,
      }),
    );
  }

  private redirectUrl(input: {
    professionalId: string | null;
    failure: string | null;
  }): string {
    const base = this.config.get<string>('PANEL_PUBLIC_URL')?.trim();
    if (!base) throw new CalendarNotConfiguredError('PANEL_PUBLIC_URL');

    // The panel lives under /app (see AppRoutesEnum in nuvia-frontend), not at the root.
    const path = input.professionalId
      ? `${PANEL_PROFESSIONALS_PATH}/${input.professionalId}`
      : PANEL_PROFESSIONALS_PATH;
    const query = input.failure
      ? `calendar=error&reason=${encodeURIComponent(input.failure)}`
      : 'calendar=connected';
    return `${base.replace(/\/$/, '')}${path}?${query}`;
  }
}

function isUsable(value: string | undefined): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_PARAM_LENGTH
  );
}
