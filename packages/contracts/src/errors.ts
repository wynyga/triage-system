import { z } from 'zod';

/** Body of every non-2xx response. */
export const apiErrorSchema = z.object({
  statusCode: z.int(),
  /** Stable machine-readable code, e.g. `VALIDATION_ERROR`, `NOT_FOUND`. */
  error: z.string(),
  message: z.string(),
  /** Field-level problems for `VALIDATION_ERROR`. */
  details: z
    .array(
      z.object({
        path: z.string(),
        message: z.string(),
      }),
    )
    .optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const API_ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  UNAUTHORIZED: 'UNAUTHORIZED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];
