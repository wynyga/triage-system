import type { SyncTarget } from '@triage/contracts';
import { errorMessage } from '../../api/client';
import { useRetrySync } from '../../api/queries';
import { Button } from '../../components/ui/Button';
import { syncTargetLabels } from './labels';

export interface RetrySyncButtonProps {
  messageId: string;
  /** Makes the accessible label unique per row, like the "Edit category" button. */
  customerName: string;
  target: SyncTarget;
}

export function RetrySyncButton({ messageId, customerName, target }: RetrySyncButtonProps) {
  const retry = useRetrySync();
  const targetLabel = syncTargetLabels[target];

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        onClick={() => retry.mutate({ id: messageId, target })}
        disabled={retry.isPending}
        aria-label={`Retry ${targetLabel} sync for message from ${customerName}`}
      >
        {retry.isPending ? 'Retrying...' : 'Retry'}
      </Button>
      {retry.isError ? (
        <p role="alert" className="text-xs text-red-700">
          {errorMessage(retry.error)}
        </p>
      ) : null}
    </div>
  );
}
