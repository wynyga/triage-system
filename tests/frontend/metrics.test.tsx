import { screen, within } from '@testing-library/react';
import { delay } from 'msw';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { apiUrl } from './support/apiUrl';
import { renderApp } from './support/render';
import { server } from './support/server';

/** The number shown in the metric card with this label. */
async function metricValue(label: string) {
  const term = await screen.findByText(label, { selector: 'dt' });
  return term.parentElement?.querySelector('dd')?.textContent;
}

function overview() {
  return screen.getByRole('region', { name: 'Overview' });
}

describe('Metrics overview', () => {
  it('shows the totals and the High/Critical count', async () => {
    renderApp();

    expect(await metricValue('Total messages')).toBe('12');
    expect(await metricValue('High / Critical')).toBe('6');
    expect(await metricValue('Awaiting analysis')).toBe('1');
    expect(await metricValue('Failed syncs')).toBe('4');
  });

  it('shows the category distribution as numbers, not only bars', async () => {
    renderApp();

    const distribution = await screen.findByRole('region', { name: /Category distribution/ });
    const items = within(distribution).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Bug/Technical Issue4 (36%)',
      'Billing3 (27%)',
      'Feature Request2 (18%)',
      'General Inquiry2 (18%)',
    ]);
  });

  it('renders a loading state first', async () => {
    server.use(
      http.get(apiUrl('/metrics/overview'), async () => {
        await delay('infinite');
        return undefined;
      }),
    );
    renderApp();

    expect(within(overview()).getByText('Loading metrics...')).toBeInTheDocument();
  });

  it('renders the error message from the API with a retry action', async () => {
    server.use(
      http.get(apiUrl('/metrics/overview'), () =>
        HttpResponse.json(
          { statusCode: 500, error: 'INTERNAL_ERROR', message: 'Database is unavailable' },
          { status: 500 },
        ),
      ),
    );
    renderApp();

    const alert = await within(overview()).findByRole('alert');
    expect(alert).toHaveTextContent('Could not load metrics');
    expect(alert).toHaveTextContent('Database is unavailable');
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeEnabled();
  });
});
