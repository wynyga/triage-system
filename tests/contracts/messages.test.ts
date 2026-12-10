import {
  DEFAULT_PAGE_SIZE,
  isEscalationUrgency,
  listMessagesQuerySchema,
  triageOutputSchema,
} from '@triage/contracts';
import { describe, expect, it } from 'vitest';

describe('listMessagesQuerySchema', () => {
  it('applies defaults when the query string is empty', () => {
    expect(listMessagesQuerySchema.parse({})).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  });

  it('coerces numeric strings and keeps valid filters', () => {
    const query = listMessagesQuerySchema.parse({
      page: '2',
      pageSize: '50',
      urgency: 'Critical',
      category: 'Billing',
    });

    expect(query).toEqual({ page: 2, pageSize: 50, urgency: 'Critical', category: 'Billing' });
  });

  it.each([{ page: '0' }, { pageSize: '101' }, { urgency: 'urgent' }, { category: 'Bug' }])(
    'rejects %o',
    (query) => {
      expect(listMessagesQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});

describe('triageOutputSchema', () => {
  it('rejects values outside the allowed enums', () => {
    const result = triageOutputSchema.safeParse({
      category: 'Bug',
      sentiment: 'Angry',
      urgency: 'Urgent',
      summary: 'Fix it.',
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues).toHaveLength(3);
  });
});

describe('isEscalationUrgency', () => {
  it.each([
    ['Low', false],
    ['Medium', false],
    ['High', true],
    ['Critical', true],
  ] as const)('%s -> %s', (urgency, expected) => {
    expect(isEscalationUrgency(urgency)).toBe(expected);
  });
});
