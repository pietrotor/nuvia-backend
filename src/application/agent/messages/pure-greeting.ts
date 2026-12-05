import { isPureGreeting as domainIsPureGreeting } from '@domain/conversations/services/message-completeness';

export function isPureGreeting(text: string | null | undefined): boolean {
  return domainIsPureGreeting(text);
}

export function greetingReply(agentName: string): string {
  return `¡Hola! Soy ${agentName}, el asistente virtual del negocio. ¿En qué te puedo ayudar?`;
}
