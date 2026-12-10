import {
  CATEGORIES,
  SENTIMENTS,
  SUMMARY_MAX_LENGTH,
  SUMMARY_MAX_SENTENCES,
  URGENCIES,
  triageOutputSchema,
  type TriageOutput,
} from '@triage/contracts';

export type TriageParseResult = { ok: true; value: TriageOutput } | { ok: false; reason: string };

/**
 * Turns raw LLM text into a validated `TriageOutput`. Pure and total: it never throws.
 *
 * Tolerates what models commonly do wrong: code fences, prose around the JSON, enum values
 * in the wrong case or spelling ("high", "bug / technical issue"), capitalised keys and
 * summaries longer than two sentences. Anything else is rejected with a reason, and the
 * caller falls back to safe defaults.
 */
export function parseTriageOutput(raw: unknown): TriageParseResult {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return { ok: false, reason: 'LLM output is empty' };
  }

  const json = extractFirstJsonObject(stripCodeFence(raw));
  if (json === null) {
    return { ok: false, reason: 'LLM output contains no complete JSON object' };
  }

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, reason: 'LLM output is not valid JSON' };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ok: false, reason: 'LLM output is not a JSON object' };
  }

  const fields = lowerCaseKeys(data as Record<string, unknown>);
  const candidate = {
    category: matchEnum(fields.category, CATEGORIES),
    sentiment: matchEnum(fields.sentiment, SENTIMENTS),
    urgency: matchEnum(fields.urgency, URGENCIES),
    summary: typeof fields.summary === 'string' ? limitSummary(fields.summary) : fields.summary,
  };

  const result = triageOutputSchema.safeParse(candidate);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    return { ok: false, reason: `LLM output failed validation (${problems})` };
  }
  return { ok: true, value: result.data };
}

/** Returns the content of the first ```...``` block, or the text unchanged. */
export function stripCodeFence(text: string): string {
  const fenced = /```[a-zA-Z]*\s*([\s\S]*?)```/.exec(text);
  return fenced?.[1] ?? text;
}

/**
 * Finds the first balanced `{...}` in the text, skipping braces inside JSON strings.
 * Returns null when there is none or it is cut off (truncated output).
 */
export function extractFirstJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) {
    return null;
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

/**
 * Case- and punctuation-insensitive enum lookup: "high" -> "High",
 * "bug / technical issue" -> "Bug/Technical Issue". Unknown values are returned as-is so
 * schema validation reports them.
 */
export function matchEnum<const T extends readonly string[]>(value: unknown, allowed: T): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const key = normalizeEnumKey(value);
  return allowed.find((option) => normalizeEnumKey(option) === key) ?? value;
}

/** Keeps at most `SUMMARY_MAX_SENTENCES` sentences and `SUMMARY_MAX_LENGTH` characters. */
export function limitSummary(summary: string): string {
  const sentences = summary
    .trim()
    .replace(/\s+/g, ' ')
    // Split after . ! ? followed by whitespace, so "Rp1.500.000" stays one token.
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => sentence !== '');
  const limited = sentences.slice(0, SUMMARY_MAX_SENTENCES).join(' ');
  if (limited.length <= SUMMARY_MAX_LENGTH) {
    return limited;
  }
  return `${limited.slice(0, SUMMARY_MAX_LENGTH - 3).trimEnd()}...`;
}

function normalizeEnumKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function lowerCaseKeys(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key.toLowerCase(), value]),
  );
}
