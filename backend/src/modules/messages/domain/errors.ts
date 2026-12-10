/** Base class for errors the presentation layer maps to HTTP responses. */
export abstract class DomainError extends Error {}

export class MessageNotFoundError extends DomainError {
  constructor(readonly messageId: string) {
    super(`Message ${messageId} was not found`);
    this.name = 'MessageNotFoundError';
  }
}

/** The requested state change is not allowed in the current state. */
export class StateConflictError extends DomainError {
  constructor(message: string) {
    super(message);
    this.name = 'StateConflictError';
  }
}

/** Thrown by the repository when `externalMessageId` already exists (unique constraint). */
export class DuplicateMessageError extends DomainError {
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
