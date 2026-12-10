import { describe, expect, it } from 'vitest';
import {
  extractFirstJsonObject,
  limitSummary,
  parseTriageOutput,
} from '../../../backend/src/modules/messages/infrastructure/llm/triage-output.parser.js';

const valid = {
  category: 'Bug/Technical Issue',
  sentiment: 'Negative',
  urgency: 'High',
  summary: 'The app force closes on the payment button. Payment flow is blocked.',
};
const validJson = JSON.stringify(valid);

function expectFailure(raw: unknown, reasonPart: string) {
  const result = parseTriageOutput(raw);
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.reason).toContain(reasonPart);
  }
}

describe('parseTriageOutput', () => {
  it('accepts a valid JSON object', () => {
    expect(parseTriageOutput(validJson)).toEqual({ ok: true, value: valid });
  });

  it('strips a ```json code fence', () => {
    expect(parseTriageOutput('```json\n' + validJson + '\n```')).toEqual({
      ok: true,
      value: valid,
    });
  });

  it('extracts the JSON object from surrounding prose', () => {
    const raw = `Sure! Here is the classification:\n${validJson}\nLet me know if you need more.`;

    expect(parseTriageOutput(raw)).toEqual({ ok: true, value: valid });
  });

  it('matches enum values regardless of case and punctuation', () => {
    const raw = JSON.stringify({
      category: 'bug / technical issue',
      sentiment: 'NEGATIVE',
      urgency: 'high',
      summary: 'Crash on pay.',
    });

    const result = parseTriageOutput(raw);

    expect(result).toEqual({
      ok: true,
      value: {
        category: 'Bug/Technical Issue',
        sentiment: 'Negative',
        urgency: 'High',
        summary: 'Crash on pay.',
      },
    });
  });

  it('accepts capitalised keys', () => {
    const raw = JSON.stringify({
      Category: 'Billing',
      Sentiment: 'Neutral',
      Urgency: 'Low',
      Summary: 'Invoice question.',
    });

    expect(parseTriageOutput(raw).ok).toBe(true);
  });

  it('rejects an unknown enum value', () => {
    expectFailure(JSON.stringify({ ...valid, urgency: 'Extreme' }), 'urgency');
  });

  it('rejects a missing field', () => {
    const { summary: _summary, ...withoutSummary } = valid;

    expectFailure(JSON.stringify(withoutSummary), 'summary');
  });

  it('trims a summary of 3+ sentences to the first 2', () => {
    const raw = JSON.stringify({
      ...valid,
      summary: 'First sentence. Second one! Third sentence? Fourth.',
    });

    const result = parseTriageOutput(raw);

    expect(result.ok && result.value.summary).toBe('First sentence. Second one!');
  });

  it('keeps braces inside strings when extracting the object', () => {
    const raw = `{"category":"Billing","sentiment":"Neutral","urgency":"Low","summary":"Asks about {braces}."}`;

    expect(parseTriageOutput(raw).ok).toBe(true);
  });

  it.each([
    ['an empty string', ''],
    ['whitespace', '   \n '],
    ['a non-string value', 42],
  ])('rejects %s as empty output', (_label, raw) => {
    expectFailure(raw, 'empty');
  });

  it('rejects text without any JSON object', () => {
    expectFailure('I am sorry, I cannot help with that.', 'no complete JSON object');
  });

  it('rejects truncated JSON', () => {
    expectFailure(validJson.slice(0, 40), 'no complete JSON object');
  });

  it('rejects malformed JSON', () => {
    expectFailure("{category: 'Billing', sentiment: 'Neutral'}", 'not valid JSON');
  });

  it('rejects an object of the wrong shape', () => {
    expectFailure(JSON.stringify({ result: valid }), 'validation');
  });

  it('never throws, whatever the input', () => {
    for (const raw of [null, undefined, {}, '{', '}{', '```', '{"a":"\\"}']) {
      expect(() => parseTriageOutput(raw)).not.toThrow();
    }
  });
});

describe('extractFirstJsonObject', () => {
  it('returns the first balanced object only', () => {
    expect(extractFirstJsonObject('x {"a":{"b":1}} y {"c":2}')).toBe('{"a":{"b":1}}');
  });

  it('handles escaped quotes inside strings', () => {
    expect(extractFirstJsonObject('{"a":"say \\"}\\" ok"}')).toBe('{"a":"say \\"}\\" ok"}');
  });
});

describe('limitSummary', () => {
  it('does not split numbers with dots', () => {
    expect(limitSummary('Charged Rp1.500.000 twice. Wants a refund. Angry.')).toBe(
      'Charged Rp1.500.000 twice. Wants a refund.',
    );
  });

  it('caps the length at 500 characters', () => {
    expect(limitSummary('a'.repeat(800))).toHaveLength(500);
  });
});
