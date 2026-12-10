/**
 * Framework-free error base classes. Any layer may throw them; the exception filter maps
 * them to HTTP status codes, so domain code never needs to know about HTTP.
 */
export abstract class AppError extends Error {}

/** Rendered as `404 NOT_FOUND`. */
export class NotFoundError extends AppError {}

/** The requested change is not allowed in the current state. Rendered as `409 CONFLICT`. */
export class ConflictError extends AppError {}
