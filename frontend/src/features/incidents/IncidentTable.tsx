import type { MessageView } from '@triage/contracts';
import { useId } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { cn } from '../../lib/cn';
import { CategoryBadge } from './CategoryBadge';
import { SyncStatusList } from './SyncStatusList';
import { UrgencyBadge } from './UrgencyBadge';

export interface IncidentTableProps {
  messages: MessageView[];
  /** True while a new filter or page is loading and the rows shown are the previous ones. */
  isStale?: boolean;
  onEditCategory: (message: MessageView) => void;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function IncidentTable({ messages, isStale = false, onEditCategory }: IncidentTableProps) {
  const captionId = useId();
  return (
    // Focusable, named scroll region so keyboard users can scroll a wide table.
    <div
      role="region"
      aria-labelledby={captionId}
      tabIndex={0}
      className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-blue-600"
    >
      <table
        aria-busy={isStale}
        className={cn(
          'w-full min-w-[60rem] border-collapse text-left text-sm',
          isStale && 'opacity-60',
        )}
      >
        <caption id={captionId} className="sr-only">
          Incident feed: customer messages with AI triage and sync status, newest first
        </caption>
        <thead className="bg-slate-50 text-xs tracking-wide text-slate-600 uppercase">
          <tr>
            <th scope="col" className="px-4 py-2 font-medium">
              Customer
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Summary
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Category
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Urgency
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Sync
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {messages.map((message) => (
            <IncidentRow key={message.id} message={message} onEditCategory={onEditCategory} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface IncidentRowProps {
  message: MessageView;
  onEditCategory: (message: MessageView) => void;
}

function IncidentRow({ message, onEditCategory }: IncidentRowProps) {
  const { triage } = message;
  const isPending = triage.status === 'pending';

  return (
    <tr className="align-top">
      <th scope="row" className="w-48 px-4 py-3 font-normal">
        <span className="block font-medium text-slate-900">{message.customerName}</span>
        <span className="block text-xs text-slate-600">{message.senderPhone}</span>
        <time dateTime={message.receivedAt} className="mt-1 block text-xs text-slate-500">
          {dateFormat.format(new Date(message.receivedAt))}
        </time>
      </th>

      <td className="max-w-md px-4 py-3">
        <TriageSummary message={message} />
        <details className="mt-2 text-xs text-slate-600">
          <summary className="cursor-pointer text-slate-700">Original message</summary>
          <p className="mt-1 whitespace-pre-line">{message.messageText}</p>
        </details>
      </td>

      {isPending ? (
        <td colSpan={2} className="px-4 py-3">
          <span className="inline-flex items-center gap-2 text-slate-600">
            <Spinner />
            Analysing...
          </span>
        </td>
      ) : (
        <>
          <td className="px-4 py-3">
            {triage.category ? <CategoryBadge category={triage.category} /> : <NotAvailable />}
            <TriageSourceMarker message={message} />
          </td>
          <td className="px-4 py-3">
            {triage.urgency ? <UrgencyBadge urgency={triage.urgency} /> : <NotAvailable />}
            {triage.sentiment ? (
              <span className="mt-1 block text-xs text-slate-600">{triage.sentiment}</span>
            ) : null}
          </td>
        </>
      )}

      <td className="px-4 py-3">
        <SyncStatusList
          messageId={message.id}
          customerName={message.customerName}
          syncs={message.syncs}
        />
      </td>

      <td className="px-4 py-3 text-right">
        <Button
          size="sm"
          variant="ghost"
          disabled={isPending}
          onClick={() => onEditCategory(message)}
          aria-label={`Change category for message from ${message.customerName}`}
        >
          Edit category
        </Button>
      </td>
    </tr>
  );
}

function TriageSummary({ message }: { message: MessageView }) {
  const { triage } = message;
  if (triage.status === 'pending') {
    return <p className="text-slate-500 italic">Waiting for AI analysis.</p>;
  }
  if (triage.status === 'failed' || !triage.summary) {
    return <p className="text-slate-500 italic">No AI summary available.</p>;
  }
  return <p className="font-medium text-slate-900">{triage.summary}</p>;
}

/** Tells operators where the values came from when it is not a normal AI result. */
function TriageSourceMarker({ message }: { message: MessageView }) {
  const { source } = message.triage;
  if (source !== 'fallback' && source !== 'manual') return null;
  return (
    <div className="mt-1">
      {source === 'fallback' ? (
        <Badge tone="amber">AI fallback</Badge>
      ) : (
        <Badge tone="blue">Edited</Badge>
      )}
    </div>
  );
}

function NotAvailable() {
  return <span className="text-slate-500">Not available</span>;
}
