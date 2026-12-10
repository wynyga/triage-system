import type { Urgency } from '@triage/contracts';
import { Badge, type BadgeTone } from '../../components/ui/Badge';

const urgencyTones: Record<Urgency, BadgeTone> = {
  Low: 'gray',
  Medium: 'amber',
  High: 'orange',
  Critical: 'red',
};

export function UrgencyBadge({ urgency }: { urgency: Urgency }) {
  return <Badge tone={urgencyTones[urgency]}>{urgency}</Badge>;
}
