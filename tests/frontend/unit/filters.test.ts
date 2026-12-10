import { describe, expect, it } from 'vitest';
import { parseIncidentFilters } from '../../../frontend/src/features/incidents/filters';

describe('parseIncidentFilters', () => {
  it('reads a valid urgency and page', () => {
    expect(parseIncidentFilters('?urgency=High&page=3')).toEqual({ urgency: 'High', page: 3 });
  });

  it('falls back to defaults for unknown or malformed values', () => {
    expect(parseIncidentFilters('?urgency=high&page=-1')).toEqual({ urgency: undefined, page: 1 });
    expect(parseIncidentFilters('?page=2.5')).toEqual({ urgency: undefined, page: 1 });
    expect(parseIncidentFilters('')).toEqual({ urgency: undefined, page: 1 });
  });
});
