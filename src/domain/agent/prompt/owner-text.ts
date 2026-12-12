// Length limits of the free text the owner writes and the agent reads. One place, so the
// DTOs that validate on save and the sanitizer that caps on composition cannot drift; the
// panel mirrors these numbers in its own constants.
export const OWNER_TEXT_LIMITS = {
  businessDescription: 4000,
  serviceDetail: 2000,
  professionalSpecialty: 255,
  professionalBio: 2000,
  // A name, a keyword or a booking question inside one catalog row.
  catalogField: 300,
  faqQuestion: 120,
  faqAnswer: 2000,
  noShowMessage: 1000,
} as const;

export interface SanitizeOwnerTextOptions {
  // For text that sits inside one line of the prompt (a catalog row): paragraphs become
  // spaces. Without it the paragraphs of the original are kept.
  singleLine?: boolean;
}

// Text the owner writes ends up inside the system prompt or a tool result. It is stored as
// she typed it and sanitized only when it is composed, so the panel never shows her words
// changed. The block that carries it is delimited and declared as data; what gets
// neutralized here is what could fake that delimiter or a new prompt section:
//   - angle brackets, which would close the delimiter tag,
//   - heading markers and bullet-less headings at the start of a line,
//   - control characters and runs of blank lines.
// Quotes, apostrophes ("L'Oréal"), "#" inside a line ("consultorio #2") and paragraphs are
// ordinary prose and stay.
export function sanitizeOwnerText(
  raw: string | null | undefined,
  maxLength: number,
  options: SanitizeOwnerTextOptions = {},
): string | null {
  if (!raw) return null;

  let text = raw
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/</g, '‹')
    .replace(/>/g, '›')
    .replace(/^[ \t]*#{1,6}[ \t]*/gm, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n');

  if (options.singleLine) {
    text = text.replace(/\s+/g, ' ');
  }

  text = text.trim();
  if (text.length === 0) return null;

  // Cut on whole characters: slicing UTF-16 units would split an emoji in two.
  const characters = Array.from(text);
  if (characters.length > maxLength) {
    text = characters.slice(0, maxLength).join('').trim();
  }

  return text.length > 0 ? text : null;
}

// The saved answers (FAQ) are keyed free text. Entries that are not text, or that are
// blank once sanitized, are dropped rather than handed to the model as "null".
export function sanitizeFaq(faq: unknown): Record<string, string> {
  if (typeof faq !== 'object' || faq === null || Array.isArray(faq)) return {};

  const clean: Record<string, string> = {};
  for (const [rawQuestion, rawAnswer] of Object.entries(faq)) {
    if (typeof rawAnswer !== 'string') continue;
    const question = sanitizeOwnerText(
      rawQuestion,
      OWNER_TEXT_LIMITS.faqQuestion,
      { singleLine: true },
    );
    const answer = sanitizeOwnerText(rawAnswer, OWNER_TEXT_LIMITS.faqAnswer);
    if (question && answer) clean[question] = answer;
  }

  return clean;
}
