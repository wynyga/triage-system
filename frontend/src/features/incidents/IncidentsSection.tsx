import type { MessageView, Urgency } from '@triage/contracts';
import { useState } from 'react';
import { errorMessage } from '../../api/client';
import { useMessages } from '../../api/queries';
import { Button } from '../../components/ui/Button';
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
  // Polling may bring a newer version of the message while the dialog is open
  // (another operator edited it). Prefer that one; keep the snapshot when the
  // row has moved off the current page, so the dialog does not vanish mid-edit.
  const editingLatest = editing
    ? (messages.data?.data.find((message) => message.id === editing.id) ?? editing)
    : null;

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

      <OverrideCategoryDialog message={editingLatest} onClose={() => setEditing(null)} />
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

  const { page, totalPages } = data.meta;
  if (data.data.length === 0 && totalPages > 0 && page > totalPages) {
    // The page in the URL no longer exists (old link, or the list shrank).
    // Say so and offer a way back instead of a misleading "no messages".
    return (
      <EmptyState title={`Page ${page} does not exist`}>
        <p>There {totalPages === 1 ? 'is only 1 page' : `are only ${totalPages} pages`}.</p>
        <Button size="sm" className="mt-3" onClick={() => onPageChange(totalPages)}>
          Go to page {totalPages}
        </Button>
      </EmptyState>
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
