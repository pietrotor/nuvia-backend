import { Inject, Injectable } from '@nestjs/common';

import { Service } from '@domain/services/entities/service.entity';
import { ServiceNotFoundError } from '@domain/services/exceptions/service.exceptions';
import {
  SERVICE_REPOSITORY,
  ServiceRepository,
} from '@domain/services/repositories/service.repository';

@Injectable()
export class GetServiceUseCase {
  constructor(
    @Inject(SERVICE_REPOSITORY)
    private readonly serviceRepository: ServiceRepository,
  ) {}

  // Scoped by tenant inside the repository: an id from another business is "not found".
  async execute(id: string): Promise<Service> {
    const service = await this.serviceRepository.findById(id);
    if (!service) throw new ServiceNotFoundError(id);
    return service;
  }
}
