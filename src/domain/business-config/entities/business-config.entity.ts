import { DEFAULT_COUNTRY_CODE } from '@domain/common/value-objects/country-code.vo';
import { Currency } from '@domain/common/value-objects/currency.vo';

import {
  BusinessCategory,
  DEFAULT_BUSINESS_CATEGORY,
} from '../value-objects/business-category.vo';
import {
  ClientReminderPolicy,
  mergeClientReminderPolicy,
} from '../value-objects/client-reminder-policy.vo';

export enum AgentTone {
  FORMAL = 'formal',
  WARM = 'warm',
}

export interface BookingPolicy {
  minLeadTimeHours: number;
  cancelRescheduleHours: number;
  noShowMessage: string;
}

export enum EmojiPolicy {
  NONE = 'none',
  LIGHT = 'light',
  EXPRESSIVE = 'expressive',
}

export enum ReplyPacing {
  SNAPPY = 'snappy',
  NATURAL = 'natural',
  PATIENT = 'patient',
}

export const DEFAULT_HUMAN_ATTENTION_LABEL_NAME = 'Requiere atención humana';

export interface AgentPolicy {
  /** Minutes of staff silence after pause before inbound can auto-resume the bot. 0 = never. */
  handoffAutoResumeMinutes: number;
  emojiPolicy: EmojiPolicy;
  // When on, Nuvi mirrors the handoff (bot paused) state onto a WhatsApp Business
  // label, and honours the owner adding/removing that label from her phone.
  // Opt-in per tenant: label sync on Evolution/Baileys is best-effort and must be
  // verified against a real device before turning on (see evolution-whatsapp-ops).
  humanAttentionLabelSync: boolean;
  // Owner-facing text of that label. Configurable so each business can word it.
  humanAttentionLabelName: string;
  // Multiplier for the inbound reply debounce. No UI in V1: tune per tenant in DB.
  replyPacing: ReplyPacing;
  // When on, a delayed reply may wait longer while the client is composing
  // (PRESENCE_UPDATE). Opt-in: Baileys presence is best-effort.
  typingAwareDebounce: boolean;
}

export const DEFAULT_AGENT_POLICY: AgentPolicy = {
  handoffAutoResumeMinutes: 60,
  emojiPolicy: EmojiPolicy.LIGHT,
  humanAttentionLabelSync: false,
  humanAttentionLabelName: DEFAULT_HUMAN_ATTENTION_LABEL_NAME,
  replyPacing: ReplyPacing.NATURAL,
  typingAwareDebounce: false,
};

// A jsonb column keeps whatever was ever written to it: a key the code no longer knows
// (the old `businessNotes`) must not survive in the entity and be written back on the
// next save.
function knownAgentPolicy(stored: Partial<AgentPolicy> = {}): AgentPolicy {
  const known = new Set<string>(Object.keys(DEFAULT_AGENT_POLICY));
  const filtered = Object.fromEntries(
    Object.entries(stored).filter(([key]) => known.has(key)),
  );
  return { ...DEFAULT_AGENT_POLICY, ...filtered };
}

export interface DayHours {
  start: string;
  end: string;
}

export type WeeklyHours = {
  mon: DayHours | null;
  tue: DayHours | null;
  wed: DayHours | null;
  thu: DayHours | null;
  fri: DayHours | null;
  sat: DayHours | null;
  sun: DayHours | null;
};

export interface BusinessConfigProps {
  id: string;
  tenantId: string;
  slug: string;
  agentName: string;
  tone: AgentTone;
  businessCategory?: BusinessCategory;
  currency: Currency;
  countryCode?: string;
  logoUrl?: string | null;
  whatsappPhone?: string | null;
  businessDescription?: string | null;
  bookingPolicy: BookingPolicy;
  agentPolicy?: Partial<AgentPolicy>;
  clientReminderPolicy?: Partial<ClientReminderPolicy>;
  faq: Record<string, string>;
  evolutionInstanceId?: string | null;
  evolutionInstanceName?: string | null;
  evolutionWebhookTokenHash?: string | null;
  // Provider id of the "human attention" label, resolved once the instance is
  // linked. Infra identity, like evolutionInstanceId; never set from the panel.
  evolutionHumanLabelId?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export class BusinessConfig {
  public readonly id: string;
  public readonly tenantId: string;
  public readonly slug: string;
  public readonly agentName: string;
  public readonly tone: AgentTone;
  // Trade the business belongs to: drives how the agent speaks and what it is allowed
  // to talk about. Assigned by support, not by the owner.
  public readonly businessCategory: BusinessCategory;
  // Currency the business charges in: every price and deposit is expressed in it
  // unless a service overrides it.
  public readonly currency: Currency;
  // ISO 3166-1 alpha-2 region for default phone parsing and display.
  public readonly countryCode: string;
  public readonly logoUrl: string | null;
  public readonly whatsappPhone: string | null;
  // What the business does and does not do, in the owner's own prose. Replaces the old
  // 500-character notes: one place for business information, read by the agent as data.
  public readonly businessDescription: string | null;
  public readonly bookingPolicy: BookingPolicy;
  public readonly agentPolicy: AgentPolicy;
  public readonly clientReminderPolicy: ClientReminderPolicy;
  public readonly faq: Record<string, string>;
  public readonly evolutionInstanceId: string | null;
  public readonly evolutionInstanceName: string | null;
  public readonly evolutionWebhookTokenHash: string | null;
  public readonly evolutionHumanLabelId: string | null;
  public readonly createdAt?: Date;
  public readonly updatedAt?: Date;

  constructor(props: BusinessConfigProps) {
    this.id = props.id;
    this.tenantId = props.tenantId;
    this.slug = props.slug;
    this.agentName = props.agentName;
    this.tone = props.tone;
    this.businessCategory = props.businessCategory ?? DEFAULT_BUSINESS_CATEGORY;
    this.currency = props.currency;
    this.countryCode = props.countryCode ?? DEFAULT_COUNTRY_CODE;
    this.logoUrl = props.logoUrl ?? null;
    this.whatsappPhone = props.whatsappPhone ?? null;
    this.businessDescription = props.businessDescription ?? null;
    this.bookingPolicy = props.bookingPolicy;
    // Rows written before a policy field existed only carry part of the object.
    this.agentPolicy = knownAgentPolicy(props.agentPolicy);
    this.clientReminderPolicy = mergeClientReminderPolicy(
      props.clientReminderPolicy,
    );
    this.faq = props.faq;
    this.evolutionInstanceId = props.evolutionInstanceId ?? null;
    this.evolutionInstanceName = props.evolutionInstanceName ?? null;
    this.evolutionWebhookTokenHash = props.evolutionWebhookTokenHash ?? null;
    this.evolutionHumanLabelId = props.evolutionHumanLabelId ?? null;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  allowsChangeWithoutPenalty(startsAt: Date, now: Date): boolean {
    const hoursAhead = (startsAt.getTime() - now.getTime()) / 3_600_000;
    return hoursAhead >= this.bookingPolicy.cancelRescheduleHours;
  }

  canSendMessages(): boolean {
    return (
      this.evolutionInstanceId !== null && this.evolutionInstanceName !== null
    );
  }
}
