import type { SyncStatus } from '@triage/contracts';
import { Badge, type BadgeTone } from '../../components/ui/Badge';

const syncStatus: Record<SyncStatus, { tone: BadgeTone; label: string }> = {
  pending: { tone: 'blue', label: 'Pending' },
  success: { tone: 'green', label: 'Synced' },
  failed: { tone: 'red', label: 'Failed' },
  skipped: { tone: 'gray', label: 'Skipped' },
};

export function SyncStatusBadge({ status }: { status: SyncStatus }) {
  const { tone, label } = syncStatus[status];
  return <Badge tone={tone}>{label}</Badge>;
}
