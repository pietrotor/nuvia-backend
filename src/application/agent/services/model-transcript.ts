import {
  Message,
  MessageDirection,
} from '@domain/conversations/entities/message.entity';

/**
 * Orders the stored history so the transcript sent to the model ends on a
 * client turn.
 *
 * Some providers (Gemini 3.x through OpenRouter) reject a request whose last
 * message belongs to the assistant ("assistant prefill") with an HTTP 400, and
 * the agent then pauses the conversation and tells the client about a
 * technical problem. The history can legitimately end on an outbound row: the
 * auto-resume bridge ("El equipo todavía no pudo atenderte...") is stored right
 * before the model is called, and a retried job or a queued follow-up can leave
 * outbound rows after the client's latest message too.
 *
 * Those rows stay in the transcript, so the model still knows what the client
 * was already told. Only the client's latest message moves after them, which is
 * the turn the model has to answer. Nothing is dropped and nothing is rewritten.
 */
export function endOnClientTurn(history: Message[]): Message[] {
  let lastInbound = -1;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index].direction === MessageDirection.INBOUND) {
      lastInbound = index;
      break;
    }
  }

  // Already ends on the client, or there is no client turn to anchor on.
  if (lastInbound === -1 || lastInbound === history.length - 1) return history;

  return [
    ...history.slice(0, lastInbound),
    ...history.slice(lastInbound + 1),
    history[lastInbound],
  ];
}
