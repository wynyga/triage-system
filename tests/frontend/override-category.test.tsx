import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { fixtureIds } from '../../frontend/src/mocks/fixtures';
import { apiUrl } from './support/apiUrl';
import { renderApp } from './support/render';
import { mockStore, server } from './support/server';

async function openDialogFor(customerName: string) {
  const app = renderApp();
  const row = await screen.findByRole('row', { name: new RegExp(customerName) });
  await app.user.click(within(row).getByRole('button', { name: /change category/i }));
  const dialog = await screen.findByRole('dialog', { name: 'Change category' });
  return { ...app, row, dialog };
}

describe('Override category dialog', () => {
  it('saves the selected category, closes, and shows the updated badge', async () => {
    const { user, row, dialog } = await openDialogFor('Siti Rahmawati');
    const form = within(dialog);
    expect(form.getByRole('radio', { name: /Billing/ })).toBeChecked();
    expect(form.getByRole('button', { name: 'Save category' })).toBeDisabled();

    await user.click(form.getByRole('radio', { name: 'General Inquiry' }));
    await user.click(form.getByRole('button', { name: 'Save category' }));

    await waitFor(() => expect(dialog).not.toBeVisible());
    expect(within(row).getByText('General Inquiry')).toBeInTheDocument();
    expect(within(row).getByText('Edited')).toBeInTheDocument();
    expect(mockStore().get(fixtureIds.billingWhatsappFailed)?.triage).toMatchObject({
      category: 'General Inquiry',
      source: 'manual',
    });
  });

  it('keeps the dialog open and shows the error when the API answers 409', async () => {
    server.use(
      http.patch(apiUrl('/messages/:id/triage'), () =>
        HttpResponse.json(
          {
            statusCode: 409,
            error: 'CONFLICT',
            message: 'Triage is still pending; the category cannot be changed yet.',
          },
          { status: 409 },
        ),
      ),
    );
    const { user, row, dialog } = await openDialogFor('Siti Rahmawati');
    const form = within(dialog);

    await user.click(form.getByRole('radio', { name: 'Feature Request' }));
    await user.click(form.getByRole('button', { name: 'Save category' }));

    expect(await form.findByRole('alert')).toHaveTextContent(
      'Triage is still pending; the category cannot be changed yet.',
    );
    expect(dialog).toBeVisible();
    expect(within(row).getByText('Billing')).toBeInTheDocument();
  });

  it('reflects a newer category that arrives by polling while the dialog is open', async () => {
    const { queryClient, dialog } = await openDialogFor('Siti Rahmawati');
    const form = within(dialog);
    const currentLabel = () => form.getByText('(current)').closest('label');
    expect(currentLabel()).toHaveTextContent('Billing');

    // Another operator changes the category; the next poll brings it in.
    mockStore().overrideCategory(fixtureIds.billingWhatsappFailed, 'Feature Request');
    await queryClient.refetchQueries();

    await waitFor(() => expect(currentLabel()).toHaveTextContent('Feature Request'));
    // The operator's own selection is kept, and it now differs from the current value.
    expect(form.getByRole('radio', { name: /Billing/ })).toBeChecked();
    expect(form.getByRole('button', { name: 'Save category' })).toBeEnabled();
  });

  it('closes on Cancel without saving', async () => {
    const { user, row, dialog } = await openDialogFor('Siti Rahmawati');

    await user.click(within(dialog).getByRole('radio', { name: 'Feature Request' }));
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(dialog).not.toBeVisible();
    expect(within(row).getByText('Billing')).toBeInTheDocument();
    expect(mockStore().get(fixtureIds.billingWhatsappFailed)?.triage.category).toBe('Billing');
  });
});
