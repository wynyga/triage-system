import { CATEGORIES, type MetricsOverview } from '@triage/contracts';
import { useId } from 'react';

function percentage(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100);
}

/**
 * Category counts as plain CSS bars. The numbers are real text, so the bars
 * are decoration only and hidden from assistive technology.
 */
export function CategoryDistribution({ byCategory }: Pick<MetricsOverview, 'byCategory'>) {
  const headingId = useId();
  const triaged = CATEGORIES.reduce((sum, category) => sum + byCategory[category], 0);

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl bg-white px-4 py-3 shadow-xs ring-1 ring-slate-200"
    >
      <h3 id={headingId} className="text-sm font-medium text-slate-600">
        Category distribution
        <span className="font-normal text-slate-500"> ({triaged} analysed)</span>
      </h3>
      {triaged === 0 ? (
        <p className="mt-3 text-sm text-slate-600">No analysed messages yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {CATEGORIES.map((category) => {
            const count = byCategory[category];
            const share = percentage(count, triaged);
            return (
              <li
                key={category}
                className="grid grid-cols-[10rem_1fr_5.5rem] items-center gap-3 text-sm"
              >
                <span className="text-slate-800">{category}</span>
                <span
                  aria-hidden="true"
                  className="h-2.5 overflow-hidden rounded-full bg-slate-100"
                >
                  <span
                    className="block h-full rounded-full bg-blue-600"
                    style={{ width: `${share}%` }}
                  />
                </span>
                <span className="text-right text-slate-700 tabular-nums">
                  {count} <span className="text-slate-500">({share}%)</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
