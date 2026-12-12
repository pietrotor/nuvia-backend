import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';

import {
  DispatchCalendarSyncUseCase,
  DueCalendarSync,
} from '@application/calendar-sync/use-cases/dispatch-calendar-sync.use-case';
import { ReconcileAppointmentCalendarEventUseCase } from '@application/calendar-sync/use-cases/reconcile-appointment-calendar-event.use-case';
import {
  TENANT_CONTEXT_PORT,
  TenantContextPort,
} from '@domain/tenants/ports/tenant-context.port';
import {
  CALENDAR_SYNC_DISPATCH_JOB,
  CALENDAR_SYNC_QUEUE,
  CALENDAR_SYNC_RECONCILE_JOB,
} from '../queue.constants';

export interface CalendarSyncReconcileJob {
  tenantId: string;
  eventId: string;
}

type CalendarSyncQueueJob = CalendarSyncReconcileJob | Record<string, never>;

// Retries, backoff and parking live in the database row (see the reconcile use
// case), so these jobs carry no BullMQ attempts of their own.
@Processor(CALENDAR_SYNC_QUEUE, { concurrency: 4 })
export class CalendarSyncProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(CalendarSyncProcessor.name);

  constructor(
    private readonly dispatch: DispatchCalendarSyncUseCase,
    private readonly reconcile: ReconcileAppointmentCalendarEventUseCase,
    @Inject(TENANT_CONTEXT_PORT)
    private readonly tenantContext: TenantContextPort,
    @InjectQueue(CALENDAR_SYNC_QUEUE)
    private readonly queue: Queue<CalendarSyncQueueJob>,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.add(
      CALENDAR_SYNC_DISPATCH_JOB,
      {},
      {
        repeat: { every: 10_000 },
        removeOnComplete: 100,
        removeOnFail: 500,
      },
    );
  }

  async process(job: Job<CalendarSyncQueueJob>): Promise<void> {
    switch (job.name) {
      case CALENDAR_SYNC_DISPATCH_JOB:
        return this.dispatchDue();
      case CALENDAR_SYNC_RECONCILE_JOB:
        return this.reconcileOne(job as Job<CalendarSyncReconcileJob>);
      default:
        this.logger.warn(`Ignored unknown job ${job.name}`);
    }
  }

  private async dispatchDue(): Promise<void> {
    const due = await this.dispatch.execute();
    await Promise.all(due.map((item) => this.enqueueReconcile(item)));
  }

  // One job per claim: the id changes with the version and the attempt, so a
  // finished job of an older claim can never swallow a new one.
  private async enqueueReconcile(item: DueCalendarSync): Promise<void> {
    await this.queue.add(
      CALENDAR_SYNC_RECONCILE_JOB,
      { tenantId: item.tenantId, eventId: item.eventId },
      {
        jobId: `calendar-sync-${item.eventId}-${item.requestedVersion}-${item.attemptCount}`,
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  private async reconcileOne(
    job: Job<CalendarSyncReconcileJob>,
  ): Promise<void> {
    await this.tenantContext.runWithTenant(job.data.tenantId, () =>
      this.reconcile.execute(job.data.eventId),
    );
  }
}
