import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { apiUrl } from './support/apiUrl';
import { renderApp } from './support/render';
import { server } from './support/server';

async function findRow(customerName: string) {
  return screen.findByRole('row', { name: new RegExp(customerName) });
}

describe('Incident table', () => {
  it('renders rows from the API with triage badges and sync status', async () => {
    renderApp();

    const row = await findRow('Budi Santoso');
    const cells = within(row);
    expect(cells.getByText(/cannot log in \(error 500\)/)).toBeInTheDocument();
    expect(cells.getByText('Bug/Technical Issue')).toBeInTheDocument();
    expect(cells.getByText('Critical')).toBeInTheDocument();
    expect(cells.getByText('Negative')).toBeInTheDocument();

    const syncs = within(cells.getByRole('list'));
    const [notion, whatsapp] = syncs.getAllByRole('listitem');
    expect(notion).toHaveTextContent('Notion');
    expect(notion).toHaveTextContent('Failed');
    expect(notion).toHaveTextContent('HTTP 429 after 4 attempts');
    expect(whatsapp).toHaveTextContent('WhatsApp');
    expect(whatsapp).toHaveTextContent('Synced');
    expect(
      cells.getByRole('button', { name: 'Retry Notion sync for message from Budi Santoso' }),
    ).toBeEnabled();
    expect(cells.queryByRole('button', { name: /^Retry WhatsApp sync/ })).not.toBeInTheDocument();
  });

  it('lists every message, newest first', async () => {
    renderApp();

    await findRow('Budi Santoso');
    const rows = screen.getAllByRole('row').slice(1); // skip the header row
    expect(rows).toHaveLength(10); // first page
    expect(rows[0]).toHaveTextContent('Rina Wulandari');
    expect(rows[1]).toHaveTextContent('Budi Santoso');
    expect(screen.getByText('Page 1 of 2 (12 messages)')).toBeInTheDocument();
  });

  it('shows "Analysing..." instead of badges while triage is pending, and blocks override', async () => {
    renderApp();

    const cells = within(await findRow('Rina Wulandari'));
    expect(cells.getByText('Analysing...')).toBeInTheDocument();
    expect(cells.queryByText('Low')).not.toBeInTheDocument();
    expect(cells.getByRole('button', { name: /change category/i })).toBeDisabled();
  });

  it('marks AI fallback and manually edited triage results', async () => {
    renderApp();

    expect(within(await findRow('Hendra Gunawan')).getByText('AI fallback')).toBeInTheDocument();
    expect(within(await findRow('Dewi Lestari')).getByText('Edited')).toBeInTheDocument();
    expect(within(await findRow('Budi Santoso')).queryByText('Edited')).not.toBeInTheDocument();
  });

  it('keeps the full original message available next to the summary', async () => {
    const { user } = renderApp();

    const cells = within(await findRow('Budi Santoso'));
    await user.click(cells.getByText('Original message'));
    expect(cells.getByText(/Saya harus bayar tagihan supplier hari ini/)).toBeVisible();
  });

  it('shows an empty state when there are no messages', async () => {
    server.use(
      http.get(apiUrl('/messages'), () =>
        HttpResponse.json({
          data: [],
          meta: { page: 1, pageSize: 10, total: 0, totalPages: 0 },
        }),
      ),
    );
    renderApp();

    expect(await screen.findByText('No messages')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the ApiError message and recovers with "Try again"', async () => {
    let fail = true;
    server.use(
      http.get(apiUrl('/messages'), () => {
        if (!fail) return undefined; // fall through to the regular handler
        return HttpResponse.json(
          {
            statusCode: 400,
            error: 'VALIDATION_ERROR',
            message: 'Request validation failed',
          },
          { status: 400 },
        );
      }),
    );
    const { user } = renderApp();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not load messages');
    expect(alert).toHaveTextContent('Request validation failed');

    fail = false;
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await findRow('Budi Santoso')).toBeInTheDocument();
  });
});
