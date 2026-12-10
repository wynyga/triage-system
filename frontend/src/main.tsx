import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createQueryClient } from './api/queryClient';
import { App } from './App';
import './index.css';

async function bootstrap(): Promise<void> {
  // Start MSW before the first render, so the first requests are already intercepted.
  // The env check is inlined (not `config.enableMsw`) so Vite can drop the mock
  // chunk entirely from builds where MSW is off.
  if (import.meta.env.VITE_ENABLE_MSW === 'true') {
    const { startWorker } = await import('./mocks/browser');
    await startWorker();
  }

  const container = document.getElementById('root');
  if (!container) throw new Error('Missing #root element in index.html');

  createRoot(container).render(
    <StrictMode>
      <QueryClientProvider client={createQueryClient()}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  );
}

void bootstrap();
