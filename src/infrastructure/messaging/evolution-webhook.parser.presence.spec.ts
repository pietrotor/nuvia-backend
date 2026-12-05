import { EvolutionWebhookParser } from './evolution-webhook.parser';

describe('EvolutionWebhookParser.parsePresenceUpdate', () => {
  const parser = new EvolutionWebhookParser();

  it('reads composing from the Baileys presence map', () => {
    expect(
      parser.parsePresenceUpdate({
        event: 'presence.update',
        data: {
          id: '59170000001@s.whatsapp.net',
          presences: {
            '59170000001@s.whatsapp.net': {
              lastKnownPresence: 'composing',
            },
          },
        },
      }),
    ).toEqual({
      clientPhoneE164: '+59170000001',
      presence: 'composing',
    });
  });

  it('ignores group chats', () => {
    expect(
      parser.parsePresenceUpdate({
        data: {
          id: '120363@g.us',
          presence: 'composing',
        },
      }),
    ).toBeNull();
  });
});
