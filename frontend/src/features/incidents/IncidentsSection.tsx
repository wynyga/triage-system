import type { MessageView, Urgency } from '@triage/contracts';
import { useState } from 'react';
import { errorMessage } from '../../api/client';
import { useMessages } from '../../api/queries';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Spinner } from '../../components/ui/Spinner';
import { IncidentTable } from './IncidentTable';
import { OverrideCategoryDialog } from './OverrideCategoryDialog';
import { Pagination } from './Pagination';
import { UrgencyFilter } from './UrgencyFilter';
import { useIncidentFilters } from './filters';

export const INCIDENT_PAGE_SIZE = 10;

export function IncidentsSection() {
  const { filters, setUrgency, setPage } = useIncidentFilters();
  const [editing, setEditing] = useState<MessageView | null>(null);
  const messages = useMessages({
    urgency: filters.urgency,
    page: filters.page,
    pageSize: INCIDENT_PAGE_SIZE,
  });

  return (
    <section
      aria-labelledby="incidents-heading"
      className="rounded-xl bg-white shadow-xs ring-1 ring-slate-200"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <h2 id="incidents-heading" className="text-base font-semibold text-slate-900">
          Incident feed
        </h2>
        <UrgencyFilter value={filters.urgency} onChange={setUrgency} />
      </div>

      <IncidentsBody
        messages={messages}
        urgency={filters.urgency}
        onEditCategory={setEditing}
        onPageChange={setPage}
      />

      <OverrideCategoryDialog message={editing} onClose={() => setEditing(null)} />
    </section>
  );
}

interface IncidentsBodyProps {
  messages: ReturnType<typeof useMessages>;
  urgency: Urgency | undefined;
  onEditCategory: (message: MessageView) => void;
  onPageChange: (page: number) => void;
}

function IncidentsBody({ messages, urgency, onEditCategory, onPageChange }: IncidentsBodyProps) {
  if (messages.isPending) {
    return (
      <div className="flex justify-center gap-2 px-4 py-10 text-sm text-slate-600">
        <Spinner />
        Loading messages...
      </div>
    );
  }

  const { data, error } = messages;
  if (!data) {
    return (
      <div className="p-4">
        <ErrorState
          title="Could not load messages"
          message={errorMessage(error)}
          onRetry={() => void messages.refetch()}
          isRetrying={messages.isFetching}
        />
      </div>
    );
  }

  if (data.data.length === 0) {
    return (
      <EmptyState title="No messages">
        {urgency
          ? `No messages with ${urgency} urgency. Try another filter.`
          : 'New customer messages appear here as soon as they arrive.'}
      </EmptyState>
    );
  }

  return (
    <>
      {error ? (
        // Polling failed after an earlier success: keep the rows, say they may be outdated.
        <p
          role="status"
          className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900"
        >
          Live updates failed: {errorMessage(error)} Showing the last loaded data.
        </p>
      ) : null}
      <IncidentTable
        messages={data.data}
        isStale={messages.isPlaceholderData}
        onEditCategory={onEditCategory}
      />
      <Pagination meta={data.meta} onPageChange={onPageChange} />
    </>
  );
}
