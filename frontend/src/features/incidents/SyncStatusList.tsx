import type { SyncState } from '@triage/contracts';
import { RetrySyncButton } from './RetrySyncButton';
import { SyncStatusBadge } from './SyncStatusBadge';
import { syncTargetLabels } from './labels';

export interface SyncStatusListProps {
  messageId: string;
  /** Names the message in the retry button's accessible label. */
  customerName: string;
  syncs: SyncState[];
}

/** One line per integration: name, status badge, and for failures the error and a retry. */
export function SyncStatusList({ messageId, customerName, syncs }: SyncStatusListProps) {
  return (
    <ul className="flex flex-col gap-2">
      {syncs.map((sync) => (
        <li key={sync.target} className="flex flex-col gap-1">
          <span className="flex items-center gap-2">
            <span className="w-18 text-xs text-slate-600">{syncTargetLabels[sync.target]}</span>
            <SyncStatusBadge status={sync.status} />
          </span>
          {sync.status === 'failed' ? (
            <div className="flex flex-col items-start gap-1 ps-20">
              {sync.lastError ? (
                <details className="text-xs text-slate-700">
                  <summary className="cursor-pointer text-red-800">Error details</summary>
                  <p className="mt-1 max-w-56 wrap-break-word">
                    {sync.lastError}
                    <span className="block text-slate-500">Attempts: {sync.attempts}</span>
                  </p>
                </details>
              ) : null}
              <RetrySyncButton
                messageId={messageId}
                customerName={customerName}
                target={sync.target}
              />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
