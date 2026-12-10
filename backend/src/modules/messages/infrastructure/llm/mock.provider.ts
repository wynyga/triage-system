import type { Category, Sentiment, TriageOutput, Urgency } from '@triage/contracts';
import type { LlmProvider } from './llm-provider.js';
import type { ChatPrompt } from './triage-prompt.js';

/**
 * Deterministic stand-in for an LLM, used when no API key is configured. Keyword rules in
 * Indonesian and English make demos and tests reproducible. It returns JSON text, so its
 * output goes through the same parser as a real model.
 *
 * Demo hook: a message containing `[mock:invalid]` returns unusable text, which shows the
 * fallback path end to end.
 */
export class MockLlmProvider implements LlmProvider {
  readonly model = 'mock-keyword-rules';

  complete(prompt: ChatPrompt): Promise<string> {
    const text = prompt.messageText;
    if (text.includes('[mock:invalid]')) {
      return Promise.resolve('Sorry, I cannot classify this message.');
    }
    return Promise.resolve(JSON.stringify(classifyByKeywords(text)));
  }
}

const KEYWORDS = {
  bug: [
    'force close',
    'error',
    'crash',
    'bug',
    'tidak bisa',
    'gak bisa',
    'nggak bisa',
    'gagal',
    'macet',
    'hang',
    'lemot',
    'lambat',
    'blank',
    'not working',
    "can't",
    'cannot',
    'broken',
  ],
  billing: [
    'bayar',
    'pembayaran',
    'tagihan',
    'refund',
    'saldo',
    'terpotong',
    'potong',
    'invoice',
    'billing',
    'charge',
    'payment',
    'langganan',
    'subscription',
    'uang',
  ],
  feature: [
    'fitur',
    'feature',
    'saran',
    'usul',
    'tambahkan',
    'request',
    'mohon ditambah',
    'would be nice',
    'please add',
    'dark mode',
  ],
  critical: [
    'uang hilang',
    'saldo hilang',
    'terpotong dua kali',
    'double charge',
    'charged twice',
    'data hilang',
    'data loss',
    'diretas',
    'hacked',
    'penipuan',
    'fraud',
    'semua pengguna',
    'all users',
    'darurat',
    'emergency',
  ],
  // "tolong" (please) is deliberately absent here and in `negative`: Indonesian customers
  // use it in almost every polite request, so it says nothing about urgency or mood.
  high: [
    'segera',
    'urgent',
    'asap',
    'force close',
    'crash',
    'tidak bisa login',
    'cannot login',
    "can't login",
    'refund',
    'gagal bayar',
    'payment failed',
  ],
  negative: [
    'kecewa',
    'marah',
    'kesal',
    'parah',
    'buruk',
    'jelek',
    'lemot',
    'force close',
    'error',
    'gagal',
    'disappointed',
    'angry',
    'terrible',
    'worst',
    'bad',
    'annoying',
  ],
  positive: [
    'terima kasih',
    'makasih',
    'mantap',
    'bagus',
    'keren',
    'suka',
    'puas',
    'thank',
    'great',
    'love',
    'awesome',
    'nice',
  ],
} as const;

const SUMMARY_LEAD: Record<Category, string> = {
  'Bug/Technical Issue': 'Customer reports a technical problem with the app.',
  Billing: 'Customer has a billing or payment issue.',
  'Feature Request': 'Customer requests a new feature or improvement.',
  'General Inquiry': 'Customer sent a general inquiry.',
};

export function classifyByKeywords(messageText: string): TriageOutput {
  const text = messageText.toLowerCase();
  const has = (words: readonly string[]) => words.some((word) => text.includes(word));

  const category: Category = has(KEYWORDS.bug)
    ? 'Bug/Technical Issue'
    : has(KEYWORDS.billing)
      ? 'Billing'
      : has(KEYWORDS.feature)
        ? 'Feature Request'
        : 'General Inquiry';

  const sentiment: Sentiment = has(KEYWORDS.negative)
    ? 'Negative'
    : has(KEYWORDS.positive)
      ? 'Positive'
      : 'Neutral';

  let urgency: Urgency;
  if (has(KEYWORDS.critical)) {
    urgency = 'Critical';
  } else if (
    has(KEYWORDS.high) ||
    (category === 'Bug/Technical Issue' && sentiment === 'Negative')
  ) {
    urgency = 'High';
  } else if (category === 'Bug/Technical Issue' || category === 'Billing') {
    urgency = 'Medium';
  } else {
    urgency = 'Low';
  }

  return {
    category,
    sentiment,
    urgency,
    summary: `${SUMMARY_LEAD[category]} ${excerpt(messageText)}`,
  };
}

/** First 120 characters of the message on one line, quoted. */
function excerpt(messageText: string): string {
  const oneLine = messageText.replace(/\s+/g, ' ').trim();
  const short = oneLine.length > 120 ? `${oneLine.slice(0, 117)}...` : oneLine;
  return `Message: "${short.replace(/[.!?]+(?=\s)/g, ',')}"`;
}
