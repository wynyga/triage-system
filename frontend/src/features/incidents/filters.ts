import { URGENCIES, type Urgency } from '@triage/contracts';
import { updateLocationSearch, useLocationSearch } from '../../lib/locationSearch';

export interface IncidentFilters {
  urgency: Urgency | undefined;
  page: number;
}

function isUrgency(value: string | null): value is Urgency {
  return (URGENCIES as readonly string[]).includes(value ?? '');
}

/** Read filters from a query string. Unknown or malformed values fall back to defaults. */
export function parseIncidentFilters(search: string): IncidentFilters {
  const params = new URLSearchParams(search);
  const urgency = params.get('urgency');
  const page = Number(params.get('page'));
  return {
    urgency: isUrgency(urgency) ? urgency : undefined,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** Incident filters kept in the URL, so a filtered view can be shared and survives reload. */
export function useIncidentFilters() {
  const filters = parseIncidentFilters(useLocationSearch());

  const setUrgency = (urgency: Urgency | undefined) =>
    updateLocationSearch((params) => {
      if (urgency) params.set('urgency', urgency);
      else params.delete('urgency');
      // A new filter starts from the first page.
      params.delete('page');
    });

  const setPage = (page: number) =>
    updateLocationSearch((params) => {
      if (page > 1) params.set('page', String(page));
      else params.delete('page');
    });

  return { filters, setUrgency, setPage };
}
