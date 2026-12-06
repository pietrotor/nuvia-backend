import { Inject, Injectable } from '@nestjs/common';

import { PlanEntitlements } from '@application/subscriptions/services/plan-entitlements.service';
import {
  CALENDAR_AUTHORIZATION_STATE_PORT,
  CalendarAuthorizationStatePort,
} from '@domain/calendar-sync/ports/calendar-authorization-state.port';
import {
  CALENDAR_AUTHORIZATION_PORT,
  CalendarAuthorizationPort,
} from '@domain/calendar-sync/ports/calendar-authorization.port';
import { TenantContextMissingError } from '@domain/common/exceptions';
import { ProfessionalNotFoundError } from '@domain/professionals/exceptions/professional.exceptions';
import {
  PROFESSIONAL_REPOSITORY,
  ProfessionalRepository,
} from '@domain/professionals/repositories/professional.repository';
import { PlanFeature } from '@domain/subscriptions/value-objects/plan-config.vo';
import {
  TENANT_CONTEXT_PORT,
  TenantContextPort,
} from '@domain/tenants/ports/tenant-context.port';

@Injectable()
export class StartProfessionalCalendarConnectionUseCase {
  constructor(
    @Inject(PROFESSIONAL_REPOSITORY)
    private readonly professionals: ProfessionalRepository,
    @Inject(CALENDAR_AUTHORIZATION_PORT)
    private readonly authorization: CalendarAuthorizationPort,
    @Inject(CALENDAR_AUTHORIZATION_STATE_PORT)
    private readonly states: CalendarAuthorizationStatePort,
    @Inject(TENANT_CONTEXT_PORT)
    private readonly tenantContext: TenantContextPort,
    private readonly entitlements: PlanEntitlements,
  ) {}

  async execute(professionalId: string): Promise<{ authorizationUrl: string }> {
    await this.entitlements.assertFeatureEnabled(PlanFeature.CALENDAR_SYNC);

    const professional = await this.professionals.findById(professionalId);
    if (!professional) throw new ProfessionalNotFoundError(professionalId);

    const tenantId = this.tenantContext.tenantId;
    if (!tenantId) throw new TenantContextMissingError(this.constructor.name);

    const { state, codeChallenge } = await this.states.issue({
      tenantId,
      professionalId: professional.id,
      userId: this.tenantContext.userId,
    });
    return {
      authorizationUrl: this.authorization.consentUrl({ state, codeChallenge }),
    };
  }
}
