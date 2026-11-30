/**
 * Robust JSON extraction from LLM output. Handles:
 *  - <think>...</think> reasoning blocks emitted by reasoning models
 *  - pure JSON
 *  - ```json fenced blocks
 *  - leading/trailing prose around a JSON object/array
 *  - trailing commas
 * Pure function (no server imports) so it can be unit tested.
 */
export function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  const stripped = trimmed
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "")
    .trim();
  const text = stripped || trimmed;
  const attempts: string[] = [text];

  const fence = text.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (fence?.[1]) attempts.push(fence[1].trim());

  const balanced = findBalanced(text);
  if (balanced) attempts.push(balanced);

  if (stripped && stripped !== trimmed) {
    const rawBalanced = findBalanced(trimmed);
    if (rawBalanced) attempts.push(rawBalanced);
  }

  for (const candidate of attempts) {
    const parsed = tryParse(candidate);
    if (parsed !== undefined) return parsed;
    const repaired = tryParse(candidate.replace(/,\s*([}\]])/g, "$1"));
    if (repaired !== undefined) return repaired;
  }
  throw new SyntaxError("No valid JSON found in model output");
}

function tryParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

/** Finds the first balanced {...} or [...] block, respecting strings. */
function findBalanced(text: string): string | null {
  const start = text.search(/[{[]/);
  if (start === -1) return null;
  const open = text[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}
