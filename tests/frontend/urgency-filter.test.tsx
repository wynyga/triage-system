import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from './support/render';
import { recordRequests } from './support/requests';

function dataRows() {
  return screen.getAllByRole('row').slice(1); // skip the header row
}

describe('Urgency filter', () => {
  it('sends the urgency query parameter and stores it in the URL', async () => {
    const requests = recordRequests('get', '/messages');
    const { user } = renderApp();
    await screen.findByRole('row', { name: /Budi Santoso/ });

    await user.selectOptions(screen.getByRole('combobox', { name: 'Urgency' }), 'High');

    await waitFor(() => expect(requests.at(-1)?.searchParams.get('urgency')).toBe('High'));
    expect(window.location.search).toBe('?urgency=High');
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    for (const row of dataRows()) expect(within(row).getByText('High')).toBeInTheDocument();
  });

  it('reads the initial filter from the URL, so a shared link opens the same view', async () => {
    window.history.replaceState(null, '', '/?urgency=Critical');
    const requests = recordRequests('get', '/messages');
    renderApp();

    expect(screen.getByRole('combobox', { name: 'Urgency' })).toHaveValue('Critical');
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    expect(requests[0]?.searchParams.get('urgency')).toBe('Critical');
  });

  it('removes the parameter and resets the page when "All" is selected', async () => {
    window.history.replaceState(null, '', '/?urgency=Low&page=2');
    const requests = recordRequests('get', '/messages');
    const { user } = renderApp();
    await waitFor(() => expect(requests).not.toHaveLength(0));

    await user.selectOptions(screen.getByRole('combobox', { name: 'Urgency' }), 'All');

    expect(window.location.search).toBe('');
    await waitFor(() => {
      const last = requests.at(-1);
      expect(last?.searchParams.has('urgency')).toBe(false);
      expect(last?.searchParams.get('page')).toBe('1');
    });
  });

  it('follows the browser Back button', async () => {
    const { user } = renderApp();
    await screen.findByRole('row', { name: /Budi Santoso/ });
    const select = screen.getByRole('combobox', { name: 'Urgency' });

    await user.selectOptions(select, 'Medium');
    expect(select).toHaveValue('Medium');

    window.history.back();
    await waitFor(() => expect(select).toHaveValue('all'));
  });

  it('pages through the results and keeps the page in the URL', async () => {
    const { user } = renderApp();
    await screen.findByRole('row', { name: /Budi Santoso/ });

    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(window.location.search).toBe('?page=2');
    expect(await screen.findByText('Page 2 of 2 (12 messages)')).toBeInTheDocument();
    await waitFor(() => expect(dataRows()).toHaveLength(2));
  });

  it('offers a way back when the page in the URL no longer exists', async () => {
    window.history.replaceState(null, '', '/?page=9');
    const { user } = renderApp();

    expect(await screen.findByText('Page 9 does not exist')).toBeInTheDocument();
    expect(screen.queryByText('No messages')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Go to page 2' }));

    expect(window.location.search).toBe('?page=2');
    await waitFor(() => expect(dataRows()).toHaveLength(2));
  });
});
