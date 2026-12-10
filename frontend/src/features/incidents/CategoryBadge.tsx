import type { Category } from '@triage/contracts';
import { Badge, type BadgeTone } from '../../components/ui/Badge';

// Quiet, distinct hues. Red/orange/amber are left to urgency so the two never compete.
const categoryTones: Record<Category, BadgeTone> = {
  'Bug/Technical Issue': 'violet',
  Billing: 'sky',
  'Feature Request': 'teal',
  'General Inquiry': 'gray',
};

export function CategoryBadge({ category }: { category: Category }) {
  return <Badge tone={categoryTones[category]}>{category}</Badge>;
}
