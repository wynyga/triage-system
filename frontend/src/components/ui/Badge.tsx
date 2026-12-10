import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type BadgeTone =
  'gray' | 'amber' | 'orange' | 'red' | 'green' | 'blue' | 'violet' | 'sky' | 'teal';

const tones: Record<BadgeTone, string> = {
  gray: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/30',
  orange: 'bg-orange-100 text-orange-800 ring-orange-600/30',
  red: 'bg-red-100 text-red-800 ring-red-600/30',
  green: 'bg-green-50 text-green-800 ring-green-600/30',
  blue: 'bg-blue-50 text-blue-800 ring-blue-600/30',
  violet: 'bg-violet-50 text-violet-800 ring-violet-600/20',
  sky: 'bg-sky-50 text-sky-800 ring-sky-600/20',
  teal: 'bg-teal-50 text-teal-800 ring-teal-600/20',
};

export interface BadgeProps {
  tone: BadgeTone;
  children: ReactNode;
  className?: string;
}

/** Coloured label. The text always carries the meaning; colour only reinforces it. */
export function Badge({ tone, children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        'ring-1 ring-inset',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
