import { ArgumentMetadata, PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

export interface ValidationIssue {
  path: string;
  message: string;
}

/** Request data failed schema validation; rendered as `400 VALIDATION_ERROR` with details. */
export class RequestValidationError extends Error {
  constructor(readonly issues: ValidationIssue[]) {
    super('Request validation failed');
    this.name = 'RequestValidationError';
  }
}

/** `rootName` names the value itself (e.g. the route param), used when the issue path is empty. */
export function toValidationIssues(error: z.ZodError, rootName = '(root)'): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join('.') || rootName,
    message: issue.message,
  }));
}

/**
 * Validates and transforms request data with a Zod schema from `@triage/contracts`.
 * Usage: `@Body(new ZodValidationPipe(incomingMessageSchema)) payload: IncomingMessagePayload`.
 */
export class ZodValidationPipe<TSchema extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: TSchema) {}

  transform(value: unknown, metadata?: ArgumentMetadata): z.output<TSchema> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new RequestValidationError(toValidationIssues(result.error, metadata?.data));
    }
    return result.data;
  }
}
