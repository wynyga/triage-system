import { errorMessage } from '../../api/client';
import { useMetrics } from '../../api/queries';
import { ErrorState } from '../../components/ui/ErrorState';
import { Spinner } from '../../components/ui/Spinner';
import { CategoryDistribution } from './CategoryDistribution';
import { MetricsCards } from './MetricsCards';

export function MetricsSection() {
  const metrics = useMetrics();

  return (
    <section aria-labelledby="metrics-heading" className="flex flex-col gap-3">
      <h2 id="metrics-heading" className="text-base font-semibold text-slate-900">
        Overview
      </h2>
      <MetricsBody metrics={metrics} />
    </section>
  );
}

function MetricsBody({ metrics }: { metrics: ReturnType<typeof useMetrics> }) {
  if (metrics.isPending) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
        <Spinner />
        Loading metrics...
      </div>
    );
  }

  const { data, error } = metrics;
  if (!data) {
    return (
      <ErrorState
        title="Could not load metrics"
        message={errorMessage(error)}
        onRetry={() => void metrics.refetch()}
        isRetrying={metrics.isFetching}
      />
    );
  }

  return (
    <>
      {error ? (
        <p role="status" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Live updates failed: {errorMessage(error)} Showing the last loaded figures.
        </p>
      ) : null}
      <MetricsCards metrics={data} />
      <CategoryDistribution byCategory={data.byCategory} />
    </>
  );
}
