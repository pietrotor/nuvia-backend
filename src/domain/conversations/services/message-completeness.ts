import { MessageKind } from '../entities/message.entity';

// Pure greeting only: "hola", "buenas tardes", with optional punctuation/emoji.
// Compound messages ("hola, quiero manicure") must keep going to the LLM.
const PURE_GREETING =
  /^\s*(hola|holi|holaa+|buen[oa]s(?:\s+(?:d[ií]as|tardes|noches))?|buen d[ií]a|hey|hi|hello)(?:\s*[!.🙂😊👋]*)?\s*$/iu;

// Openings that almost always mean another bubble is coming.
const OPENING_FRAGMENT =
  /^\s*(una consulta|quería preguntar|queria preguntar|tengo una duda|disculp[ae]|perd[oó]n|oye|mira|mir[aá]|eh+|este+|este\.\.|este\.\.\.)\s*[!,.…]*\s*$/iu;

const TRAILING_FRAGMENT = /[:,…]\s*$/u;

export function isPureGreeting(text: string | null | undefined): boolean {
  if (!text) return false;
  return PURE_GREETING.test(text.normalize('NFC'));
}

// Heuristic used only to stretch the inbound debounce: a false "incomplete" costs
// a few extra seconds of wait; a false "complete" costs a brusque double reply.
export function looksIncomplete(
  text: string | null | undefined,
  kind: MessageKind,
): boolean {
  if (kind !== MessageKind.TEXT) {
    return !text?.trim();
  }
  if (!text?.trim()) return true;

  const normalized = text.normalize('NFC').trim();
  if (isPureGreeting(normalized)) return true;
  if (OPENING_FRAGMENT.test(normalized)) return true;
  if (TRAILING_FRAGMENT.test(normalized)) return true;

  const words = normalized.split(/\s+/).filter(Boolean);
  if (words.length <= 2 && !/[?¿]/.test(normalized)) return true;

  return false;
}
