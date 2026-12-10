import { Button } from './Button';

export interface ErrorStateProps {
  title: string;
  message: string;
  onRetry: () => void;
  isRetrying?: boolean;
}

/** Full replacement for a view whose data could not be loaded at all. */
export function ErrorState({ title, message, onRetry, isRetrying = false }: ErrorStateProps) {
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-4 text-sm">
      <p className="font-medium text-red-900">{title}</p>
      <p className="mt-1 text-red-800">{message}</p>
      <Button className="mt-3" onClick={onRetry} disabled={isRetrying}>
        {isRetrying ? 'Retrying...' : 'Try again'}
      </Button>
    </div>
  );
}
