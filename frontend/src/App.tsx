import { config } from './config';
import { IncidentsSection } from './features/incidents/IncidentsSection';
import { MetricsSection } from './features/metrics/MetricsSection';

export function App() {
  const pollSeconds = Math.round(config.pollIntervalMs / 1000);
  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-baseline justify-between gap-2 px-4 py-4">
          <h1 className="text-xl font-semibold">Incident Triage Dashboard</h1>
          <p className="text-sm text-slate-600">
            Updates every {pollSeconds} s while this tab is open
            {config.enableMsw ? ' · Mock data (MSW)' : ''}
          </p>
        </div>
      </header>
      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6">
        <MetricsSection />
        <IncidentsSection />
      </main>
    </div>
  );
}
