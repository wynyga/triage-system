import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { fixtureIds } from '../../frontend/src/mocks/fixtures';
import { apiUrl } from './support/apiUrl';
import { renderApp } from './support/render';
import { recordRequests } from './support/requests';
import { server } from './support/server';

describe('Retry sync button', () => {
  it('calls the retry endpoint for the failed target and is disabled while in flight', async () => {
    // Hold the response until the test has checked the in-flight state.
    let release: () => void = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post(apiUrl('/messages/:id/syncs/:target/retry'), async () => {
        await released;
        return undefined; // then let the regular handler answer
      }),
    );
    // Registered last so it runs first (`server.use` prepends handlers).
    const requests = recordRequests('post', '/messages/:id/syncs/:target/retry');
    const { user } = renderApp();
    const row = await screen.findByRole('row', { name: /Budi Santoso/ });

    await user.click(
      within(row).getByRole('button', { name: 'Retry Notion sync for message from Budi Santoso' }),
    );

    const button = within(row).getByRole('button', {
      name: 'Retry Notion sync for message from Budi Santoso',
    });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Retrying...');
    expect(requests.map((url) => url.pathname)).toEqual([
      `/api/messages/${fixtureIds.criticalNotionFailed}/syncs/notion/retry`,
    ]);

    release();

    // The sync is back to pending: no more failure, no more retry button.
    await waitFor(() =>
      expect(
        within(row).queryByRole('button', {
          name: 'Retry Notion sync for message from Budi Santoso',
        }),
      ).toBeNull(),
    );
    const [notion] = within(row).getAllByRole('listitem');
    expect(notion).toHaveTextContent('Pending');
    expect(notion).not.toHaveTextContent('HTTP 429');
  });

  it('shows the API error when the retry is refused', async () => {
    server.use(
      http.post(apiUrl('/messages/:id/syncs/:target/retry'), () =>
        HttpResponse.json(
          { statusCode: 409, error: 'CONFLICT', message: 'Only a failed sync can be retried.' },
          { status: 409 },
        ),
      ),
    );
    const { user } = renderApp();
    const row = await screen.findByRole('row', { name: /Siti Rahmawati/ });

    await user.click(
      within(row).getByRole('button', {
        name: 'Retry WhatsApp sync for message from Siti Rahmawati',
      }),
    );

    expect(await within(row).findByRole('alert')).toHaveTextContent(
      'Only a failed sync can be retried.',
    );
    expect(
      within(row).getByRole('button', {
        name: 'Retry WhatsApp sync for message from Siti Rahmawati',
      }),
    ).toBeEnabled();
  });
});
