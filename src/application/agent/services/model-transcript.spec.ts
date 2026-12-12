import {
  Message,
  MessageDirection,
  MessageKind,
} from '@domain/conversations/entities/message.entity';

import { endOnClientTurn } from './model-transcript';

function message(
  id: string,
  direction: MessageDirection,
  content: string,
): Message {
  return new Message({
    id,
    tenantId: 'tenant-id',
    conversationId: 'conversation-id',
    providerMessageId: `provider-${id}`,
    inReplyToProviderMessageId: null,
    direction,
    kind: MessageKind.TEXT,
    content,
    occurredAt: new Date(),
  });
}

const ids = (history: Message[]) => history.map((item) => item.id);

describe('endOnClientTurn', () => {
  it('leaves a history that already ends on the client untouched', () => {
    const history = [
      message('c1', MessageDirection.INBOUND, 'Hola'),
      message('a1', MessageDirection.OUTBOUND, '¡Hola!'),
      message('c2', MessageDirection.INBOUND, 'Quiero una cita'),
    ];

    expect(endOnClientTurn(history)).toBe(history);
  });

  it('moves the latest client message after the auto-resume bridge', () => {
    const history = [
      message('a0', MessageDirection.OUTBOUND, 'Recibí tu comprobante.'),
      message('c1', MessageDirection.INBOUND, 'Pasame el qr'),
      message('c2', MessageDirection.INBOUND, 'Hola'),
      message('bridge', MessageDirection.OUTBOUND, 'Te sigo ayudando yo.'),
    ];

    expect(ids(endOnClientTurn(history))).toEqual(['a0', 'c1', 'bridge', 'c2']);
  });

  it('keeps every trailing outbound row, in order, before the client turn', () => {
    const history = [
      message('c1', MessageDirection.INBOUND, 'Hola'),
      message('bridge', MessageDirection.OUTBOUND, 'Te sigo ayudando yo.'),
      message('followup', MessageDirection.OUTBOUND, 'Un dato más.'),
    ];

    expect(ids(endOnClientTurn(history))).toEqual(['bridge', 'followup', 'c1']);
  });

  it('does not drop or rewrite anything', () => {
    const history = [
      message('c1', MessageDirection.INBOUND, 'Hola'),
      message('bridge', MessageDirection.OUTBOUND, 'Te sigo ayudando yo.'),
    ];

    const ordered = endOnClientTurn(history);

    expect(ordered).toHaveLength(history.length);
    expect(new Set(ordered)).toEqual(new Set(history));
  });

  it('does not mutate the stored history', () => {
    const history = [
      message('c1', MessageDirection.INBOUND, 'Hola'),
      message('bridge', MessageDirection.OUTBOUND, 'Te sigo ayudando yo.'),
    ];

    endOnClientTurn(history);

    expect(ids(history)).toEqual(['c1', 'bridge']);
  });

  it('returns the history as is when there is no client turn to anchor on', () => {
    const history = [message('a1', MessageDirection.OUTBOUND, 'Hola')];

    expect(endOnClientTurn(history)).toBe(history);
    expect(endOnClientTurn([])).toEqual([]);
  });
});
