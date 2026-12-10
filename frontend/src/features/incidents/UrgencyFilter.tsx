import { URGENCIES, type Urgency } from '@triage/contracts';
import { useId } from 'react';

export interface UrgencyFilterProps {
  value: Urgency | undefined;
  onChange: (urgency: Urgency | undefined) => void;
}

const ALL = 'all';

function toUrgency(value: string): Urgency | undefined {
  return URGENCIES.find((urgency) => urgency === value);
}

export function UrgencyFilter({ value, onChange }: UrgencyFilterProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        Urgency
      </label>
      <select
        id={id}
        value={value ?? ALL}
        onChange={(event) => onChange(toUrgency(event.target.value))}
        className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        <option value={ALL}>All</option>
        {URGENCIES.map((urgency) => (
          <option key={urgency} value={urgency}>
            {urgency}
          </option>
        ))}
      </select>
    </div>
  );
}
