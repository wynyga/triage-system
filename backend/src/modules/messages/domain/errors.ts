import { ConflictError, NotFoundError } from '../../../shared/errors/app-errors.js';

export class MessageNotFoundError extends NotFoundError {
  constructor(readonly messageId: string) {
    super(`Message ${messageId} was not found`);
    this.name = 'MessageNotFoundError';
  }
}

/** The requested state change is not allowed in the current state. */
export class StateConflictError extends ConflictError {
  constructor(message: string) {
    super(message);
    this.name = 'StateConflictError';
  }
}

/** Thrown by the repository when `externalMessageId` already exists (unique constraint). */
export class DuplicateMessageError extends Error {
  constructor(readonly externalMessageId: string) {
    super(`Message ${externalMessageId} already exists`);
    this.name = 'DuplicateMessageError';
  }
}

/** Human-readable description of any thrown value, for `lastError` / `error` columns. */
export function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return typeof error === 'string' ? error : 'Unknown error';
}
