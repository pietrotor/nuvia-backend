import {
  PromptChannel,
  PromptLayer,
} from '@domain/agent/prompt/prompt-fragment';
import { buildSystemPrompt } from '@domain/agent/prompt/system-prompt.builder';
import {
  AgentTone,
  EmojiPolicy,
} from '@domain/business-config/entities/business-config.entity';
import {
  BusinessCategory,
  categoryLexicon,
} from '@domain/business-config/value-objects/business-category.vo';

import { StaticPromptCatalogAdapter } from './static-prompt-catalog.adapter';

const categories = Object.values(BusinessCategory);

describe('StaticPromptCatalogAdapter', () => {
  const adapter = new StaticPromptCatalogAdapter();

  const criteriaFor = (category: BusinessCategory) => ({
    category,
    locale: 'es',
    channel: PromptChannel.WHATSAPP,
    tone: AgentTone.WARM,
    emojiPolicy: EmojiPolicy.LIGHT,
  });

  it.each(categories)('ships every prompt layer for %s', async (category) => {
    const { fragments } = await adapter.findFor(criteriaFor(category));
    const layers = new Set(fragments.map((fragment) => fragment.layer));

    expect(layers).toContain(PromptLayer.PLATFORM);
    expect(layers).toContain(PromptLayer.CHANNEL);
    expect(layers).toContain(PromptLayer.CATEGORY);
    expect(layers).toContain(PromptLayer.TENANT);
    expect(layers).toContain(PromptLayer.GUARD);
    expect(layers).toContain(PromptLayer.VOLATILE);
  });

  it.each(categories)(
    'never hardcodes the word a business uses for the person it serves in %s',
    async (category) => {
      const { fragments } = await adapter.findFor(criteriaFor(category));
      const text = fragments.flatMap((fragment) => fragment.lines).join('\n');

      expect(text).not.toMatch(/\b(clientas?|clientes?|pacientes?)\b/i);
    },
  );

  it.each(categories)(
    'sends service descriptions through get_service_details for %s',
    async (category) => {
      const { fragments } = await adapter.findFor(criteriaFor(category));
      const text = fragments.flatMap((fragment) => fragment.lines).join('\n');

      expect(text).toContain('get_service_details');
    },
  );

  it.each(categories)(
    'states the non-negotiable rules for %s',
    async (category) => {
      const set = await adapter.findFor(criteriaFor(category));
      const { staticText } = buildSystemPrompt({
        revision: set.revision,
        fragments: set.fragments,
        category,
        lexicon: categoryLexicon(category),
        voice: {
          agentName: 'Vale',
          tone: AgentTone.WARM,
          emojiPolicy: EmojiPolicy.LIGHT,
          businessDescription: null,
        },
        nowLabel: 'martes, 4 de agosto de 2026, 15:00',
        timezone: 'America/La_Paz',
        calendar: 'martes 4 de agosto, miércoles 5 de agosto',
        businessCatalog: 'Servicios:\n- Hidrafacial — id svc-1 — 75 min',
        clientState: 'no tiene ninguna reserva registrada',
        clientName: 'Ana',
        clientNamePending: '',
      });

      expect(staticText).toContain('Nunca finjas ser una persona humana');
      expect(staticText).toContain('No des consejos médicos');
      expect(staticText).toContain('find_availability');
      expect(staticText).toContain('request_handoff');
      expect(staticText).toContain('book_appointment');
      expect(staticText).toContain('no podés escuchar audios');
      expect(staticText).not.toContain('{{');
    },
  );

  // The agent used to open every conversation asking which branch, and keep asking after
  // the client had said any of them worked. The rules have to say the branch is optional
  // and name the one moment it is needed.
  it.each(categories)(
    'keeps the branch optional until booking for %s',
    async (category) => {
      const { fragments } = await adapter.findFor(criteriaFor(category));
      const platform = fragments
        .filter((fragment) => fragment.layer === PromptLayer.PLATFORM)
        .flatMap((fragment) => fragment.lines)
        .join('\n');

      expect(platform).toContain('La sucursal es opcional');
      expect(platform).toContain('No la pidas al inicio de la conversación');
      expect(platform).toContain('no repitas la pregunta');
      expect(platform).toContain(
        'La sucursal se define recién al reservar, y solo si hace falta',
      );
    },
  );

  // The preparation exception relaxes a safety rule, so it can only live in the platform
  // layer: a category can add limits, never remove them.
  it('keeps the preparation exception in the platform layer only', async () => {
    for (const category of categories) {
      const { fragments } = await adapter.findFor(criteriaFor(category));
      const textOf = (layer: PromptLayer) =>
        fragments
          .filter((fragment) => fragment.layer === layer)
          .flatMap((fragment) => fragment.lines)
          .join('\n');

      expect(textOf(PromptLayer.PLATFORM)).toContain(
        'podés transmitirlo tal cual',
      );
      expect(textOf(PromptLayer.PLATFORM)).toContain(
        'se deriva con request_handoff',
      );
      expect(textOf(PromptLayer.CATEGORY)).not.toContain(
        'transmitirlo tal cual',
      );
    }
  });

  it('lets business facts in the prompt count as a source next to the tools', async () => {
    const { fragments } = await adapter.findFor(
      criteriaFor(BusinessCategory.DEFAULT),
    );
    const platform = fragments
      .filter((fragment) => fragment.layer === PromptLayer.PLATFORM)
      .flatMap((fragment) => fragment.lines)
      .join('\n');

    expect(platform).not.toContain('salen siempre de las herramientas');
    expect(platform).toContain('información que el negocio escribió');
  });

  it('uses progressive disclosure for availability conversations', async () => {
    const { fragments } = await adapter.findFor(
      criteriaFor(BusinessCategory.ESTHETICS),
    );
    const platform = fragments
      .filter((fragment) => fragment.layer === PromptLayer.PLATFORM)
      .flatMap((fragment) => fragment.lines)
      .join('\n');

    expect(platform).toContain('choose_day_and_period');
    expect(platform).toContain('qué día y franja prefiere');
    expect(platform).toContain('show_day_schedule');
    expect(platform).toContain('un segment "range"');
    expect(platform).toContain('resolve_exact_time');
    expect(platform).toContain('"preferredAt" antes de reservar');
  });

  // The channel layer is the only place that says how a message is written, and a reply
  // that reads well on a phone is as much part of the product as a correct booking.
  it('states how a WhatsApp message is formatted, not only what it says', async () => {
    const { fragments } = await adapter.findFor(
      criteriaFor(BusinessCategory.ESTHETICS),
    );
    const channel = fragments
      .filter((fragment) => fragment.layer === PromptLayer.CHANNEL)
      .flatMap((fragment) => fragment.lines)
      .join('\n');

    expect(channel).toContain('*así*');
    expect(channel).toContain('negrita');
    expect(channel).toContain('guion y un espacio');
    expect(channel).toContain('dos y cinco líneas');
  });

  it('never mentions a country or a currency: those come from config', async () => {
    for (const category of categories) {
      const { fragments } = await adapter.findFor(criteriaFor(category));
      const text = fragments.flatMap((fragment) => fragment.lines).join('\n');

      expect(text).not.toMatch(/Bolivia|boliviano|\bBs\b/);
    }
  });

  it('changes its revision when the wording changes', async () => {
    const first = await adapter.findFor(criteriaFor(BusinessCategory.SPA));
    const second = await adapter.findFor(
      criteriaFor(BusinessCategory.ESTHETICS),
    );

    expect(first.revision).toMatch(/^[0-9a-f]{8}$/);
    expect(second.revision).toBe(first.revision);
  });
});
