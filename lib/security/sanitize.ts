/**
 * Input hygiene for user-generated text. React escapes all rendered text, and
 * the app never uses dangerouslySetInnerHTML for user/AI content; these helpers
 * additionally normalize input before it is stored or sent to the AI.
 */

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function cleanText(input: string, maxLength = 5000): string {
  return input.replace(CONTROL_CHARS, "").replace(/\r\n/g, "\n").trim().slice(0, maxLength);
}

export function cleanLine(input: string, maxLength = 200): string {
  return cleanText(input, maxLength).replace(/\s+/g, " ");
}

/**
 * Wraps untrusted user text before embedding it in a prompt, so the model
 * treats it as data. Backticks are neutralized to keep the delimiter intact.
 */
export function quoteForPrompt(input: string): string {
  return `"""${input.replace(/"""/g, '"\u200b""')}"""`;
}

/** Normalizes an answer for lenient comparison (case, punctuation, whitespace, diacritics optional). */
export function normalizeAnswer(input: string, stripDiacritics = false): string {
  let s = input.toLocaleLowerCase().trim();
  if (stripDiacritics) s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return s
    .replace(/[’`´]/g, "'")
    .replace(/[.,!?¿¡;:"“”«»()[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
