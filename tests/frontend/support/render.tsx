import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createQueryClient } from '../../../frontend/src/api/queryClient';
import { App } from '../../../frontend/src/App';

/** Render the whole dashboard against the MSW handlers, with retries off for speed. */
export function renderApp() {
  const queryClient = createQueryClient({ queries: { retry: false } });
  const user = userEvent.setup();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
  return { ...view, user, queryClient };
}
