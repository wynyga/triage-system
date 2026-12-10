import { useEffect, useRef, type ReactNode } from 'react';

export interface DialogProps {
  open: boolean;
  /** Called whenever the dialog closes, including through Esc. */
  onClose: () => void;
  /** Id of the heading that names the dialog. */
  labelledBy: string;
  children: ReactNode;
}

/**
 * Controlled wrapper around the native modal `<dialog>`. `showModal()` gives us
 * the top layer, an inert page, focus containment, Esc to close and focus
 * return to the trigger, so none of that is re-implemented here.
 */
export function Dialog({ open, onClose, labelledBy, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl bg-white p-0 text-slate-900 shadow-xl"
    >
      {open ? children : null}
    </dialog>
  );
}
