import type { MetricsOverview } from '@triage/contracts';
import { cn } from '../../lib/cn';

interface Card {
  label: string;
  value: number;
  hint: string;
  emphasis?: boolean;
}

function toCards(metrics: MetricsOverview): Card[] {
  return [
    { label: 'Total messages', value: metrics.totalMessages, hint: 'All received messages' },
    {
      label: 'High / Critical',
      value: metrics.escalatedCount,
      hint: 'Escalated to Notion and WhatsApp',
      emphasis: metrics.escalatedCount > 0,
    },
    {
      label: 'Awaiting analysis',
      value: metrics.pendingTriageCount,
      hint: 'Triage still in progress',
    },
    {
      label: 'Failed syncs',
      value: metrics.failedSyncCount,
      hint: 'Need a manual retry',
      emphasis: metrics.failedSyncCount > 0,
    },
  ];
}

export function MetricsCards({ metrics }: { metrics: MetricsOverview }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {toCards(metrics).map((card) => (
        <div
          key={card.label}
          className={cn(
            'flex flex-col rounded-xl bg-white px-4 py-3 shadow-xs ring-1 ring-slate-200',
            card.emphasis && 'ring-red-300',
          )}
        >
          <dt className="text-sm font-medium text-slate-600">{card.label}</dt>
          <dd className="order-first text-3xl font-semibold text-slate-900 tabular-nums">
            {card.value}
          </dd>
          <dd className="text-xs text-slate-500">{card.hint}</dd>
        </div>
      ))}
    </dl>
  );
}
