import { CATEGORIES, type Category, type MessageView } from '@triage/contracts';
import { useId, useState, type FormEvent } from 'react';
import { errorMessage } from '../../api/client';
import { useOverrideCategory } from '../../api/queries';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';

export interface OverrideCategoryDialogProps {
  /** The message being edited; `null` keeps the dialog closed. */
  message: MessageView | null;
  onClose: () => void;
}

export function OverrideCategoryDialog({ message, onClose }: OverrideCategoryDialogProps) {
  const titleId = useId();
  return (
    <Dialog open={message !== null} onClose={onClose} labelledBy={titleId}>
      {message ? (
        // Keyed so the selection and any previous error reset for each message.
        <OverrideCategoryForm
          key={message.id}
          message={message}
          titleId={titleId}
          onDone={onClose}
        />
      ) : null}
    </Dialog>
  );
}

interface OverrideCategoryFormProps {
  message: MessageView;
  titleId: string;
  onDone: () => void;
}

function OverrideCategoryForm({ message, titleId, onDone }: OverrideCategoryFormProps) {
  const current = message.triage.category;
  const [selected, setSelected] = useState<Category | null>(current);
  const override = useOverrideCategory();
  const errorId = useId();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    override.mutate({ id: message.id, category: selected }, { onSuccess: onDone });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-6">
      <div>
        <h1 id={titleId} className="text-lg font-semibold">
          Change category
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Message from {message.customerName}. Only the category changes; urgency, summary and syncs
          stay as they are.
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-slate-800">Category</legend>
        {CATEGORIES.map((category) => (
          <label
            key={category}
            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50"
          >
            <input
              type="radio"
              name="category"
              value={category}
              checked={selected === category}
              onChange={() => setSelected(category)}
              className="size-4 accent-blue-700"
            />
            {category}
            {category === current ? <span className="text-slate-500">(current)</span> : null}
          </label>
        ))}
      </fieldset>

      {override.isError ? (
        <p
          id={errorId}
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {errorMessage(override.error)}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>Cancel</Button>
        <Button
          type="submit"
          variant="primary"
          disabled={!selected || selected === current || override.isPending}
          aria-describedby={override.isError ? errorId : undefined}
        >
          {override.isPending ? 'Saving...' : 'Save category'}
        </Button>
      </div>
    </form>
  );
}
