import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { DelayedError, Job, Queue } from 'bullmq';

import { RecordInboundMessageUseCase } from '@application/agent/use-cases/record-inbound-message.use-case';
import { ReplyToConversationUseCase } from '@application/agent/use-cases/reply-to-conversation.use-case';
import { HandleNotificationCommandUseCase } from '@application/appointment-notifications/use-cases/handle-notification-command.use-case';
import { EnsureHumanAttentionLabelUseCase } from '@application/messaging/use-cases/ensure-human-attention-label.use-case';
import { SyncConversationLabelUseCase } from '@application/conversations/use-cases/sync-conversation-label.use-case';
import { CaptureInboundDepositReceiptUseCase } from '@application/deposits/use-cases/capture-inbound-deposit-receipt.use-case';
import { parseNotificationCommand } from '@domain/appointment-notifications/value-objects/notification-command.vo';
import {
  BUSINESS_CONFIG_REPOSITORY,
  BusinessConfigRepository,
} from '@domain/business-config/repositories/business-config.repository';
import {
  DEFAULT_AGENT_POLICY,
  ReplyPacing,
} from '@domain/business-config/entities/business-config.entity';
import { CLOCK_PORT, ClockPort } from '@domain/common/ports/clock.port';
import { MessageKind } from '@domain/conversations/entities/message.entity';
import {
  circadianSlowdown,
  replyDebounceMs,
} from '@domain/messaging/services/human-pacing';
import {
  TYPING_SIGNAL_PORT,
  TypingSignalPort,
} from '@domain/messaging/ports/typing-signal.port';
import {
  TENANT_CONTEXT_PORT,
  TenantContextPort,
} from '@domain/tenants/ports/tenant-context.port';
import {
  TENANT_REPOSITORY,
  TenantRepository,
} from '@domain/tenants/repositories/tenant.repository';
import { ConversationTurnGate } from '@infrastructure/messaging/conversation-turn.gate';
import { EvolutionWebhookParser } from '@infrastructure/messaging/evolution-webhook.parser';
import {
  CONVERSATION_REPLY_JOB,
  INBOUND_MESSAGE_JOB,
  INBOUND_MESSAGES_QUEUE,
  LABEL_ASSOCIATION_JOB,
  LABEL_ENSURE_JOB,
} from '../queue.constants';

export interface InboundMessageJob {
  tenantId: string;
  providerMessageId: string;
  payload: unknown;
}

export interface ConversationReplyJob {
  tenantId: string;
  conversationId: string;
  clientId: string;
  clientPhoneE164: string;
  providerMessageId: string;
  // Wall-clock when the first delayed reply for this trigger was scheduled.
  // Used as a hard ceiling when presence keeps extending the wait.
  waitStartedAtMs?: number;
  typingExtensions?: number;
}

export interface LabelAssociationJob {
  tenantId: string;
  chatJid: string;
  labelId: string;
  action: 'add' | 'remove';
}

export interface LabelEnsureJob {
  tenantId: string;
}

type InboundQueueJob =
  | InboundMessageJob
  | ConversationReplyJob
  | LabelAssociationJob
  | LabelEnsureJob;

// A reply spends most of its time waiting: the debounce, the agent thinking and
// the typing indicator. Serialising those would stall every other tenant.
const CONCURRENCY = 10;

const FALLBACK_TIMEZONE = 'America/La_Paz';
const TURN_LOCK_RETRY_MS = 2_000;
const TYPING_EXTENSION_MS = 3_000;
const TYPING_EXTENSION_MAX = 4;
const TYPING_AWARE_SOFT_MAX_MS = 25_000;

@Processor(INBOUND_MESSAGES_QUEUE, { concurrency: CONCURRENCY })
export class InboundMessagesProcessor extends WorkerHost {
  private readonly logger = new Logger(InboundMessagesProcessor.name);

  constructor(
    private readonly parser: EvolutionWebhookParser,
    private readonly recordInboundMessage: RecordInboundMessageUseCase,
    private readonly replyToConversation: ReplyToConversationUseCase,
    private readonly handleNotificationCommand: HandleNotificationCommandUseCase,
    private readonly syncConversationLabel: SyncConversationLabelUseCase,
    private readonly ensureHumanAttentionLabel: EnsureHumanAttentionLabelUseCase,
    private readonly captureDepositReceipt: CaptureInboundDepositReceiptUseCase,
    @Inject(TENANT_CONTEXT_PORT)
    private readonly tenantContext: TenantContextPort,
    @Inject(TENANT_REPOSITORY)
    private readonly tenants: TenantRepository,
    @Inject(BUSINESS_CONFIG_REPOSITORY)
    private readonly businessConfigs: BusinessConfigRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: ClockPort,
    @Inject(TYPING_SIGNAL_PORT)
    private readonly typingSignals: TypingSignalPort,
    private readonly turnGate: ConversationTurnGate,
    @InjectQueue(INBOUND_MESSAGES_QUEUE)
    private readonly queue: Queue<InboundQueueJob>,
  ) {
    super();
  }

  async process(job: Job<InboundQueueJob>): Promise<void> {
    switch (job.name) {
      case INBOUND_MESSAGE_JOB:
        return this.record(job as Job<InboundMessageJob>);
      case CONVERSATION_REPLY_JOB:
        return this.reply(job as Job<ConversationReplyJob>);
      case LABEL_ASSOCIATION_JOB:
        return this.syncLabel(job as Job<LabelAssociationJob>);
      case LABEL_ENSURE_JOB:
        return this.ensureLabel(job as Job<LabelEnsureJob>);
      default:
        this.logger.warn(`Ignored unknown job ${job.name}`);
    }
  }

  private async reply(job: Job<ConversationReplyJob>): Promise<void> {
    const { tenantId, conversationId } = job.data;

    const shouldWaitForTyping = await this.tenantContext.runWithTenant(
      tenantId,
      () => this.shouldExtendForTyping(job.data),
    );
    if (shouldWaitForTyping) {
      const extensions = (job.data.typingExtensions ?? 0) + 1;
      await job.updateData({
        ...job.data,
        waitStartedAtMs: job.data.waitStartedAtMs ?? Date.now(),
        typingExtensions: extensions,
      });
      await job.moveToDelayed(Date.now() + TYPING_EXTENSION_MS, job.token);
      throw new DelayedError();
    }

    const token = await this.turnGate.tryAcquire(tenantId, conversationId);
    if (!token) {
      await job.moveToDelayed(Date.now() + TURN_LOCK_RETRY_MS, job.token);
      throw new DelayedError();
    }

    try {
      await this.tenantContext.runWithTenant(tenantId, () =>
        this.replyToConversation.execute(job.data),
      );
    } finally {
      await this.turnGate.release(tenantId, conversationId, token);
    }
  }

  private async shouldExtendForTyping(
    data: ConversationReplyJob,
  ): Promise<boolean> {
    const config = await this.businessConfigs.findByTenant();
    if (config?.agentPolicy.typingAwareDebounce !== true) return false;

    const waitStartedAtMs = data.waitStartedAtMs ?? Date.now();
    const elapsed = Date.now() - waitStartedAtMs;
    if (elapsed >= TYPING_AWARE_SOFT_MAX_MS) return false;
    if ((data.typingExtensions ?? 0) >= TYPING_EXTENSION_MAX) return false;

    return this.typingSignals.isComposing({
      tenantId: data.tenantId,
      clientPhoneE164: data.clientPhoneE164,
    });
  }

  private async syncLabel(job: Job<LabelAssociationJob>): Promise<void> {
    await this.tenantContext.runWithTenant(job.data.tenantId, () =>
      this.syncConversationLabel.execute({
        chatJid: job.data.chatJid,
        labelId: job.data.labelId,
        action: job.data.action,
      }),
    );
  }

  private async ensureLabel(job: Job<LabelEnsureJob>): Promise<void> {
    await this.tenantContext.runWithTenant(job.data.tenantId, () =>
      this.ensureHumanAttentionLabel.execute(),
    );
  }

  private async record(job: Job<InboundMessageJob>): Promise<void> {
    const message = this.parser.parse(job.data.payload);
    if (!message) {
      this.logger.debug(`Ignored unsupported inbound job ${job.id}`);
      return;
    }

    const { tenantId, providerMessageId } = job.data;
    const command = parseNotificationCommand(message.content);
    if (command) {
      const handled = await this.tenantContext.runWithTenant(tenantId, () =>
        this.handleNotificationCommand.execute({
          tenantId,
          phoneE164: message.clientPhoneE164,
          providerMessageId,
          command,
        }),
      );
      if (handled) return;
    }

    const recorded = await this.tenantContext.runWithTenant(tenantId, () =>
      this.recordInboundMessage.execute({
        ...message,
        providerMessageId,
        allowRecovery: job.attemptsMade > 0,
      }),
    );
    if (!recorded.needsReply) return;

    if (message.kind === MessageKind.IMAGE) {
      const replyJobId = `${tenantId}-reply-${recorded.conversationId}`;
      const existingReply = await this.queue.getJob(replyJobId);
      const existingReplyState = existingReply
        ? await existingReply.getState()
        : undefined;
      const shouldContinueAgent =
        existingReplyState === 'active' ||
        existingReplyState === 'delayed' ||
        existingReplyState === 'waiting' ||
        Boolean(message.content?.trim());
      const outcome = await this.tenantContext.runWithTenant(tenantId, () =>
        this.captureDepositReceipt.execute({
          tenantId,
          clientId: recorded.clientId,
          conversationId: recorded.conversationId,
          clientPhoneE164: message.clientPhoneE164,
          providerMessageId,
          inReplyToProviderMessageId: message.inReplyToProviderMessageId,
          deferAmbiguousReply: shouldContinueAgent,
          occurredAt: message.occurredAt,
        }),
      );
      if (outcome !== 'not_expected') {
        if (shouldContinueAgent) {
          await this.replaceDelayedReply(
            replyJobId,
            {
              tenantId,
              conversationId: recorded.conversationId,
              clientId: recorded.clientId,
              clientPhoneE164: message.clientPhoneE164,
              providerMessageId,
              waitStartedAtMs: Date.now(),
              typingExtensions: 0,
            },
            {
              text: message.content,
              kind: message.kind,
              previousGapMs: recorded.previousGapMs,
            },
          );
        }
        return;
      }
    }

    // One delayed reply per conversation: later messages in a burst replace the
    // pending job so the LLM runs once against the full history.
    const replyJobId = `${tenantId}-reply-${recorded.conversationId}`;
    await this.replaceDelayedReply(
      replyJobId,
      {
        tenantId,
        conversationId: recorded.conversationId,
        clientId: recorded.clientId,
        clientPhoneE164: message.clientPhoneE164,
        providerMessageId,
        waitStartedAtMs: Date.now(),
        typingExtensions: 0,
      },
      {
        text: message.content,
        kind: message.kind,
        previousGapMs: recorded.previousGapMs,
      },
    );
  }

  private async replaceDelayedReply(
    jobId: string,
    data: ConversationReplyJob,
    signals: {
      text: string | null;
      kind: MessageKind;
      previousGapMs: number | null;
    },
  ): Promise<void> {
    const existing = await this.queue.getJob(jobId);
    const state = existing ? await existing.getState() : undefined;

    // A running reply can't be removed and won't see this message, so the new
    // one queues under its own id instead of being dropped as a duplicate.
    // The turn lock + stillCurrentTurn abort keep the active one from sending
    // a brusque answer once this newer job owns the conversation.
    if (state === 'active') {
      await this.enqueueReply(
        `${jobId}-${data.providerMessageId}`,
        data,
        signals,
      );
      return;
    }

    // Pending jobs are superseded by this one; finished jobs only linger in the
    // completed/failed sets, where BullMQ would still reject the id as taken.
    if (existing) {
      await existing.remove().catch(() => undefined);
    }

    await this.enqueueReply(jobId, data, signals);
  }

  private async enqueueReply(
    jobId: string,
    data: ConversationReplyJob,
    signals: {
      text: string | null;
      kind: MessageKind;
      previousGapMs: number | null;
    },
  ): Promise<void> {
    const delay = await this.tenantContext.runWithTenant(data.tenantId, () =>
      this.computeReplyDelay(data.tenantId, signals),
    );
    await this.queue.add(CONVERSATION_REPLY_JOB, data, {
      jobId,
      delay,
      attempts: 3,
      backoff: { type: 'exponential', delay: 2_000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    });
  }

  private async computeReplyDelay(
    tenantId: string,
    signals: {
      text: string | null;
      kind: MessageKind;
      previousGapMs: number | null;
    },
  ): Promise<number> {
    const [tenant, config] = await Promise.all([
      this.tenants.findById(tenantId),
      this.businessConfigs.findByTenant(),
    ]);
    const slowdown = circadianSlowdown({
      now: this.clock.now(),
      timezone: tenant?.timezone ?? FALLBACK_TIMEZONE,
    });
    const pacing =
      config?.agentPolicy.replyPacing ?? DEFAULT_AGENT_POLICY.replyPacing;

    return replyDebounceMs({
      text: signals.text,
      kind: signals.kind,
      previousGapMs: signals.previousGapMs,
      slowdown,
      pacing: pacing as ReplyPacing,
    });
  }
}
