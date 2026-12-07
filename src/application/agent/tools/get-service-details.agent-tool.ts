import { Injectable } from '@nestjs/common';

import { BranchResolver } from '@application/branches/services/branch-resolver.service';
import { ListBranchProfessionalsUseCase } from '@application/branches/use-cases/list-branch-professionals.use-case';
import { ListBranchServicesUseCase } from '@application/branches/use-cases/list-branch-services.use-case';
import { ListProfessionalsUseCase } from '@application/professionals/use-cases/list-professionals.use-case';
import { GetServiceUseCase } from '@application/services/use-cases/get-service.use-case';
import {
  OWNER_TEXT_LIMITS,
  sanitizeOwnerText,
} from '@domain/agent/prompt/owner-text';
import { clockTimes } from '@domain/agent/services/offered-times';
import {
  BranchNotFoundError,
  BranchRequiredError,
} from '@domain/branches/exceptions/branch.exceptions';
import { resolveEffectiveBranchService } from '@domain/branches/services/effective-branch-service';
import { ServiceNotFoundError } from '@domain/services/exceptions/service.exceptions';
import { AgentContext, AgentTool, AgentToolResult } from './agent-tool';
import { asObject, requiredUuid } from './tool-input';

function detail(raw: string | null): string | null {
  return sanitizeOwnerText(raw, OWNER_TEXT_LIMITS.serviceDetail);
}

@Injectable()
export class GetServiceDetailsAgentTool implements AgentTool {
  readonly definition = {
    name: 'get_service_details',
    description:
      'Devuelve lo que el negocio cargó de UN servicio: descripción, qué incluye, qué no incluye, preparación previa, duración, precio, seña y quiénes lo hacen. Llamala cuando quien escribe pregunte en qué consiste, qué incluye, cómo prepararse o qué diferencia hay entre servicios. Usá solo lo que devuelve: lo que no aparezca ahí no se sabe.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['serviceId'],
      properties: {
        serviceId: {
          type: 'string',
          description:
            'Identificador (UUID) del servicio, tal como figura en el catálogo o en list_services.',
        },
      },
    },
  };

  constructor(
    private readonly getService: GetServiceUseCase,
    private readonly branchResolver: BranchResolver,
    private readonly listBranchServices: ListBranchServicesUseCase,
    private readonly listBranchProfessionals: ListBranchProfessionalsUseCase,
    private readonly listProfessionals: ListProfessionalsUseCase,
  ) {}

  async execute(
    input: unknown,
    context: AgentContext,
  ): Promise<AgentToolResult> {
    const serviceId = requiredUuid(asObject(input), 'serviceId');

    const service = await this.findActiveService(serviceId);
    if (!service) {
      return {
        status: 'warning',
        summary: 'Ese servicio no existe o ya no está activo.',
        nextActions: [
          'Llamar a list_services y usar un id de esa lista, o derivar si no hay un servicio que corresponda.',
        ],
      };
    }

    // The branch is optional: a multi-branch tenant can ask what a treatment is before it
    // has picked a location, and then there is no single price or team to state.
    let branchId: string | null = null;
    try {
      branchId = (
        await this.branchResolver.resolve(context.branchId ?? undefined)
      ).id;
    } catch (error) {
      if (error instanceof BranchNotFoundError && context.branchId) {
        return {
          status: 'warning',
          summary: 'La sucursal de esta conversación ya no está disponible.',
          nextActions: ['Llamar a list_branches y fijar otra con set_branch.'],
        };
      }
      // No active branch at all behaves like "none pinned": the details still apply.
      if (
        !(error instanceof BranchRequiredError) &&
        !(error instanceof BranchNotFoundError)
      ) {
        throw error;
      }
    }

    let price: string | null = null;
    let depositAmount: string | null = null;
    let teamIds: Set<string> | null = null;
    if (branchId) {
      const [offers, assignments] = await Promise.all([
        this.listBranchServices.execute(branchId, true),
        this.listBranchProfessionals.execute(branchId, true),
      ]);
      const offer = offers.find((row) => row.serviceId === service.id);
      if (!offer) {
        return {
          status: 'warning',
          summary:
            'Ese servicio no se ofrece en la sucursal de esta conversación.',
          nextActions: [
            'Llamar a list_services para ver qué se ofrece en esta sucursal.',
          ],
        };
      }
      const effective = resolveEffectiveBranchService(service, offer);
      price = effective.price.display();
      depositAmount = effective.depositAmount?.display() ?? null;
      teamIds = new Set(assignments.map((row) => row.professionalId));
    }

    const professionals = (await this.listProfessionals.execute())
      .filter(
        (professional) =>
          professional.isActive &&
          service.professionalIds.includes(professional.id) &&
          (teamIds === null || teamIds.has(professional.id)),
      )
      .map((professional) => ({
        id: professional.id,
        name: professional.name,
        specialty: sanitizeOwnerText(
          professional.specialty,
          OWNER_TEXT_LIMITS.professionalSpecialty,
          { singleLine: true },
        ),
      }));

    const name =
      sanitizeOwnerText(service.name, OWNER_TEXT_LIMITS.catalogField, {
        singleLine: true,
      }) ?? '';
    const description = detail(service.description);
    const includes = detail(service.includes);
    const excludes = detail(service.excludes);
    const preparation = detail(service.preparation);
    const hasDetails = [description, includes, excludes, preparation].some(
      (text) => text !== null,
    );

    return {
      status: 'success',
      summary: hasDetails
        ? `Detalles del servicio "${name}".`
        : `El negocio no cargó detalles de "${name}", solo duración, precio y equipo.`,
      // A clock time the owner wrote in these texts ("de 9:00 a 12:00") is a time the
      // agent may repeat; without it the check on invented times would block the answer.
      offerableTimes: clockTimes(
        [description, includes, excludes, preparation]
          .filter((text): text is string => text !== null)
          .join('\n'),
      ),
      data: {
        id: service.id,
        name,
        durationMinutes: service.durationMinutes,
        price,
        requiresDeposit: service.requiresDeposit,
        depositAmount,
        depositPercent: service.depositPercent,
        description,
        includes,
        excludes,
        preparation,
        professionals,
      },
      nextActions: hasDetails
        ? [
            'Contar solo lo que figura en estos datos. Si preguntan algo que no está, decir que no lo sabés y ofrecer consultarlo con el equipo.',
          ]
        : [
            'No inventar en qué consiste el servicio. Decir que no tenés ese detalle y ofrecer consultarlo con el equipo.',
          ],
    };
  }

  private async findActiveService(serviceId: string) {
    try {
      const service = await this.getService.execute(serviceId);
      return service.isActive ? service : null;
    } catch (error) {
      if (error instanceof ServiceNotFoundError) return null;
      throw error;
    }
  }
}
